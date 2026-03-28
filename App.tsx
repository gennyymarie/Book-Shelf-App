import React from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import AnxietyBookshelf from './src/AnxietyBookshelf';

export default function App() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FDF6EC" />
      <AnxietyBookshelf />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDF6EC',
  },
});
