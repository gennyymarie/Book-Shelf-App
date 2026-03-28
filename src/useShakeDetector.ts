import { useEffect, useRef } from 'react';
import { Accelerometer } from 'expo-sensors';

const SHAKE_THRESHOLD = 1.8; // g-force magnitude above which we register a shake
const SHAKE_COOLDOWN_MS = 800; // minimum ms between shakes

export function useShakeDetector(onShake: () => void) {
  const lastShakeTime = useRef(0);
  const onShakeRef = useRef(onShake);
  onShakeRef.current = onShake;

  useEffect(() => {
    Accelerometer.setUpdateInterval(50); // 20 Hz polling

    const subscription = Accelerometer.addListener(({ x, y, z }) => {
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      const now = Date.now();

      if (
        magnitude > SHAKE_THRESHOLD &&
        now - lastShakeTime.current > SHAKE_COOLDOWN_MS
      ) {
        lastShakeTime.current = now;
        onShakeRef.current();
      }
    });

    return () => subscription.remove();
  }, []);
}
