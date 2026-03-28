import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Matter from 'matter-js';
import * as Haptics from 'expo-haptics';

import { BOOKS, BOOKS_PER_SHELF, NUM_SHELVES, TOTAL_BOOKS, BookData } from './books';
import { useShakeDetector } from './useShakeDetector';

// ─── Layout constants ────────────────────────────────────────────────────────

const { width: SW, height: SH } = Dimensions.get('window');

const FRAME = 16;        // wooden frame thickness (px)
const SHELF_BOARD = 11; // horizontal shelf board thickness (px)

const OUTER = {
  left: 14,
  right: SW - 14,
  top: 110,
  bottom: SH - 108,
};

const INNER = {
  left: OUTER.left + FRAME,
  right: OUTER.right - FRAME,
  top: OUTER.top + FRAME,
  bottom: OUTER.bottom - FRAME,
};

const INNER_W = INNER.right - INNER.left;
const INNER_H = INNER.bottom - INNER.top;

// 4 equal sections: top 3 hold books, bottom is the chaos pit
const SECTION_H = INNER_H / (NUM_SHELVES + 1);

// Y of the TOP edge of each horizontal shelf board
const SHELF_YS = Array.from({ length: NUM_SHELVES }, (_, i) =>
  Math.round(INNER.top + SECTION_H * (i + 1))
);

// Book visual height (slightly less than section to leave breathing room)
const BK_H = Math.round(SECTION_H - 18);

// ─── Types ───────────────────────────────────────────────────────────────────

interface BookState {
  x: number;
  y: number;
  angle: number;
}

// ─── Helper: compute initial book positions ───────────────────────────────────

function computeInitialPositions(): { x: number; y: number }[] {
  return BOOKS.map((book, idx) => {
    const shelfIdx = Math.floor(idx / BOOKS_PER_SHELF);
    const posInShelf = idx % BOOKS_PER_SHELF;

    // Accumulate x offsets for books earlier on this shelf
    const shelfStart = shelfIdx * BOOKS_PER_SHELF;
    let xOffset = 3; // small left gap
    for (let i = shelfStart; i < shelfStart + posInShelf; i++) {
      xOffset += BOOKS[i].width + 2;
    }

    const bx = INNER.left + xOffset + book.width / 2;

    // Books sit ON TOP of the shelf board (whose top edge is SHELF_YS[shelfIdx])
    const shelfTopY = SHELF_YS[shelfIdx];
    const by = shelfTopY - BK_H / 2;

    return { x: bx, y: by };
  });
}

// ─── Main component ──────────────────────────────────────────────────────────

export default function AnxietyBookshelf() {
  const engineRef = useRef<Matter.Engine | null>(null);
  const bookBodiesRef = useRef<Matter.Body[]>([]);
  const initialPositions = useRef(computeInitialPositions());
  const rafRef = useRef<number>(0);
  const lastTickRef = useRef(0);
  const isAnimatingRef = useRef(false);

  const [bookStates, setBookStates] = useState<BookState[]>(() =>
    initialPositions.current.map(p => ({ x: p.x, y: p.y, angle: 0 }))
  );
  const [isCalm, setIsCalm] = useState(true);
  const [shakeCount, setShakeCount] = useState(0);

  // ── Physics world setup ───────────────────────────────────────────────────

  const buildWorld = useCallback(() => {
    if (engineRef.current) {
      Matter.Engine.clear(engineRef.current);
    }

    const engine = Matter.Engine.create({ gravity: { x: 0, y: 2.5 } });
    engineRef.current = engine;
    const world = engine.world;

    // Static boundary bodies matching the visual wooden frame
    const outerCX = (OUTER.left + OUTER.right) / 2;
    const outerCY = (OUTER.top + OUTER.bottom) / 2;
    const outerW = OUTER.right - OUTER.left;
    const outerH = OUTER.bottom - OUTER.top;

    const walls = [
      // Bottom frame
      Matter.Bodies.rectangle(outerCX, OUTER.bottom - FRAME / 2, outerW, FRAME, {
        isStatic: true, friction: 0.9, label: 'wall',
      }),
      // Top frame (ceiling)
      Matter.Bodies.rectangle(outerCX, OUTER.top + FRAME / 2, outerW, FRAME, {
        isStatic: true, friction: 0.9, label: 'wall',
      }),
      // Left frame
      Matter.Bodies.rectangle(OUTER.left + FRAME / 2, outerCY, FRAME, outerH, {
        isStatic: true, friction: 0.9, label: 'wall',
      }),
      // Right frame
      Matter.Bodies.rectangle(OUTER.right - FRAME / 2, outerCY, FRAME, outerH, {
        isStatic: true, friction: 0.9, label: 'wall',
      }),
    ];

    // Horizontal shelf boards
    const shelfBoards = SHELF_YS.map(shelfTopY =>
      Matter.Bodies.rectangle(
        (INNER.left + INNER.right) / 2,
        shelfTopY + SHELF_BOARD / 2,
        INNER_W,
        SHELF_BOARD,
        { isStatic: true, friction: 0.8, label: 'shelf' }
      )
    );

    Matter.Composite.add(world, [...walls, ...shelfBoards]);

    // Book bodies — start as static so they sit perfectly still
    const bodies = initialPositions.current.map((pos, idx) => {
      const book = BOOKS[idx];
      const body = Matter.Bodies.rectangle(pos.x, pos.y, book.width, BK_H, {
        isStatic: true,
        friction: 0.7,
        restitution: 0.15,
        frictionStatic: 0.9,
        density: 0.003,
        label: `book_${idx}`,
      });
      return body;
    });

    Matter.Composite.add(world, bodies);
    bookBodiesRef.current = bodies;

    setBookStates(initialPositions.current.map(p => ({ x: p.x, y: p.y, angle: 0 })));
    setIsCalm(true);
  }, []);

  // ── Physics loop ──────────────────────────────────────────────────────────

  const startLoop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    lastTickRef.current = Date.now();
    isAnimatingRef.current = true;

    const tick = () => {
      if (!isAnimatingRef.current) return;

      const now = Date.now();
      const delta = Math.min(now - lastTickRef.current, 33); // cap at ~30fps min
      lastTickRef.current = now;

      const engine = engineRef.current;
      if (engine) {
        Matter.Engine.update(engine, delta);

        const newStates = bookBodiesRef.current.map(body => ({
          x: body.position.x,
          y: body.position.y,
          angle: body.angle,
        }));
        setBookStates(newStates);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  // ── Shake handler ─────────────────────────────────────────────────────────

  const handleShake = useCallback(() => {
    if (!engineRef.current) return;

    // Unfreeze all books and throw them around
    bookBodiesRef.current.forEach(body => {
      Matter.Body.setStatic(body, false);
    });

    // Apply a random chaotic impulse to each book
    bookBodiesRef.current.forEach(body => {
      const fx = (Math.random() - 0.5) * 0.12;
      const fy = -(0.04 + Math.random() * 0.09); // mostly upward initially
      Matter.Body.applyForce(body, body.position, { x: fx, y: fy });
      Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.25);
    });

    setIsCalm(false);
    setShakeCount(n => n + 1);

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    }
  }, []);

  // ── Reset handler ─────────────────────────────────────────────────────────

  const handleReset = useCallback(() => {
    buildWorld();
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [buildWorld]);

  // ── Shake another burst (for "keep shaking" button) ──────────────────────

  const handleShakeMore = useCallback(() => {
    if (!engineRef.current || isCalm) return;

    bookBodiesRef.current.forEach(body => {
      if (body.isStatic) Matter.Body.setStatic(body, false);
      const fx = (Math.random() - 0.5) * 0.15;
      const fy = (Math.random() - 0.5) * 0.1;
      Matter.Body.applyForce(body, body.position, { x: fx, y: fy });
      Matter.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.3);
    });

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
  }, [isCalm]);

  useShakeDetector(handleShake);

  useEffect(() => {
    buildWorld();
    startLoop();
    return () => {
      isAnimatingRef.current = false;
      cancelAnimationFrame(rafRef.current);
      if (engineRef.current) Matter.Engine.clear(engineRef.current);
    };
  }, [buildWorld, startLoop]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={styles.screen}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>ANXIETY BOOKSHELF</Text>
        <Text style={styles.subtitle}>
          {isCalm ? 'Shake your phone to unleash the chaos' : `Shook ${shakeCount}× — pure chaos`}
        </Text>
      </View>

      {/* Dark background fill behind books */}
      <View
        style={[
          styles.shelfBack,
          {
            left: INNER.left,
            top: INNER.top,
            width: INNER_W,
            height: INNER.bottom - INNER.top,
          },
        ]}
      />

      {/* Shelf boards (visual) */}
      {SHELF_YS.map((shelfTopY, idx) => (
        <View
          key={idx}
          style={[
            styles.shelfBoard,
            {
              left: INNER.left,
              top: shelfTopY,
              width: INNER_W,
              height: SHELF_BOARD,
            },
          ]}
        />
      ))}

      {/* Books — physics-driven, absolutely positioned on screen */}
      {bookStates.map((state, idx) => {
        const book = BOOKS[idx];
        return (
          <BookView
            key={book.id}
            book={book}
            x={state.x}
            y={state.y}
            angle={state.angle}
            bookHeight={BK_H}
          />
        );
      })}

      {/* Wooden frame — rendered ON TOP of books to clip edges naturally */}
      <View style={[styles.framePiece, { left: OUTER.left, top: OUTER.top, width: OUTER.right - OUTER.left, height: FRAME }]} />
      <View style={[styles.framePiece, { left: OUTER.left, top: OUTER.bottom - FRAME, width: OUTER.right - OUTER.left, height: FRAME }]} />
      <View style={[styles.framePiece, { left: OUTER.left, top: OUTER.top, width: FRAME, height: OUTER.bottom - OUTER.top }]} />
      <View style={[styles.framePiece, { left: OUTER.right - FRAME, top: OUTER.top, width: FRAME, height: OUTER.bottom - OUTER.top }]} />

      {/* Frame corner accents (give it depth) */}
      <View style={[styles.frameInnerBorder, {
        left: OUTER.left + FRAME - 3,
        top: OUTER.top + FRAME - 3,
        width: INNER_W + 6,
        height: INNER.bottom - INNER.top + 6,
      }]} />

      {/* Footer buttons */}
      <View style={styles.footer}>
        {!isCalm && (
          <TouchableOpacity style={[styles.btn, styles.btnSecondary]} onPress={handleShakeMore} activeOpacity={0.7}>
            <Text style={styles.btnSecondaryText}>Shake More</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[styles.btn, styles.btnPrimary]} onPress={handleReset} activeOpacity={0.7}>
          <Text style={styles.btnPrimaryText}>{isCalm ? 'All Good ✓' : 'Reset Shelf'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ─── Book sub-component ───────────────────────────────────────────────────────

interface BookViewProps {
  book: BookData;
  x: number;
  y: number;
  angle: number;
  bookHeight: number;
}

function BookView({ book, x, y, angle, bookHeight }: BookViewProps) {
  return (
    <View
      style={{
        position: 'absolute',
        left: x - book.width / 2,
        top: y - bookHeight / 2,
        width: book.width,
        height: bookHeight,
        backgroundColor: book.color,
        transform: [{ rotate: `${angle}rad` }],
        zIndex: 5,
        // Subtle top highlight stripe
        borderTopWidth: 2,
        borderTopColor: 'rgba(255,255,255,0.25)',
      }}
    >
      {/* Spine label */}
      <Text
        style={{
          color: book.textColor,
          fontSize: 7,
          fontWeight: '700',
          textAlign: 'center',
          letterSpacing: 0.5,
          marginTop: 4,
          lineHeight: 8,
          opacity: 0.9,
        }}
        numberOfLines={5}
      >
        {book.title}
      </Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const WOOD = '#8B5E3C';
const WOOD_DARK = '#6B4423';
const WOOD_SHELF = '#A8784A';

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FDF6EC',
  },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: OUTER.top,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 36,
    paddingHorizontal: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#3D2B1F',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 12,
    color: '#8B6A50',
    marginTop: 3,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  shelfBack: {
    position: 'absolute',
    backgroundColor: '#2C1A0E',
    zIndex: 0,
  },
  shelfBoard: {
    position: 'absolute',
    backgroundColor: WOOD_SHELF,
    zIndex: 3,
    // subtle shadow effect using borders
    borderTopWidth: 2,
    borderTopColor: '#C4956A',
    borderBottomWidth: 2,
    borderBottomColor: '#5A3A1A',
  },
  framePiece: {
    position: 'absolute',
    backgroundColor: WOOD,
    zIndex: 10,
  },
  frameInnerBorder: {
    position: 'absolute',
    borderWidth: 3,
    borderColor: WOOD_DARK,
    zIndex: 9,
    backgroundColor: 'transparent',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 108,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 28,
    paddingHorizontal: 20,
  },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    maxWidth: 180,
  },
  btnPrimary: {
    backgroundColor: '#3D2B1F',
  },
  btnPrimaryText: {
    color: '#FDF6EC',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  btnSecondary: {
    backgroundColor: '#F0E4D4',
    borderWidth: 1.5,
    borderColor: '#C4956A',
  },
  btnSecondaryText: {
    color: '#5A3A1A',
    fontSize: 15,
    fontWeight: '600',
  },
});
