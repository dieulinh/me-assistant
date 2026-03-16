import { Audio } from 'expo-av';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

type RecordingMode = 'ambient' | 'voice' | null;
type PlayingMode = 'ambient' | 'voice' | null;

export default function HomeScreen() {
  const [activeMode, setActiveMode] = useState<RecordingMode>(null);
  const [ambientUri, setAmbientUri] = useState<string | null>(null);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [playingMode, setPlayingMode] = useState<PlayingMode>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  useEffect(() => {
    return () => {
      recordingRef.current?.stopAndUnloadAsync();
      soundRef.current?.unloadAsync();
    };
  }, []);

  async function requestPermission() {
    const { granted } = await Audio.requestPermissionsAsync();
    if (!granted) {
      Alert.alert('Permission required', 'Microphone access is needed to record audio.');
      return false;
    }
    return true;
  }

  async function startRecording(mode: RecordingMode) {
    if (!(await requestPermission())) return;

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });

    const options = Audio.RecordingOptionsPresets.HIGH_QUALITY;

    const { recording } = await Audio.Recording.createAsync(options);
    recordingRef.current = recording;
    setActiveMode(mode);
  }

  async function stopRecording(mode: RecordingMode) {
    if (!recordingRef.current) return;
    await recordingRef.current.stopAndUnloadAsync();
    const uri = recordingRef.current.getURI();
    recordingRef.current = null;
    setActiveMode(null);

    if (mode === 'ambient') {
      setAmbientUri(uri ?? null);
    } else {
      setVoiceUri(uri ?? null);
    }
  }

  async function handleAmbientPress() {
    if (activeMode === 'ambient') {
      await stopRecording('ambient');
    } else if (activeMode === null) {
      await startRecording('ambient');
    }
  }

  async function handleVoicePress() {
    if (activeMode === 'voice') {
      await stopRecording('voice');
    } else if (activeMode === null) {
      await startRecording('voice');
    }
  }

  async function playRecording(mode: 'ambient' | 'voice') {
    const uri = mode === 'ambient' ? ambientUri : voiceUri;
    if (!uri) return;

    // Stop any currently playing sound first
    if (soundRef.current) {
      await soundRef.current.stopAsync();
      await soundRef.current.unloadAsync();
      soundRef.current = null;
      if (playingMode === mode) {
        setPlayingMode(null);
        return;
      }
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
    });

    const { sound } = await Audio.Sound.createAsync({ uri });
    soundRef.current = sound;
    setPlayingMode(mode);

    await sound.playAsync();
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        setPlayingMode(null);
        sound.unloadAsync();
        soundRef.current = null;
      }
    });
  }

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="title" style={styles.title}>
        Recorder
      </ThemedText>

      {/* Ambient / System Sound Button */}
      <View style={styles.card}>
        <ThemedText type="subtitle">Ambient Sound</ThemedText>
        <ThemedText style={styles.description}>
          Captures any sound playing around the device
        </ThemedText>
        <TouchableOpacity
          style={[
            styles.button,
            activeMode === 'ambient' ? styles.buttonRecording : styles.buttonIdle,
            activeMode !== null && activeMode !== 'ambient' && styles.buttonDisabled,
          ]}
          onPress={handleAmbientPress}
          disabled={activeMode !== null && activeMode !== 'ambient'}
          activeOpacity={0.8}>
          <ThemedText style={styles.buttonText}>
            {activeMode === 'ambient' ? '⏹ Stop Recording' : '🎵 Record Ambient'}
          </ThemedText>
        </TouchableOpacity>
        {ambientUri && (
          <>
            <ThemedText style={styles.savedLabel} numberOfLines={1}>
              Saved: {ambientUri.split('/').pop()}
            </ThemedText>
            <TouchableOpacity
              style={[styles.button, styles.buttonPlay, playingMode === 'ambient' && styles.buttonPlaying]}
              onPress={() => playRecording('ambient')}
              activeOpacity={0.8}>
              <ThemedText style={styles.buttonText}>
                {playingMode === 'ambient' ? '⏹ Stop Playback' : '▶️ Play Ambient'}
              </ThemedText>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Voice / Microphone Button */}
      <View style={styles.card}>
        <ThemedText type="subtitle">Voice Recording</ThemedText>
        <ThemedText style={styles.description}>
          Records someone speaking directly into the phone
        </ThemedText>
        <TouchableOpacity
          style={[
            styles.button,
            activeMode === 'voice' ? styles.buttonRecording : styles.buttonIdle,
            activeMode !== null && activeMode !== 'voice' && styles.buttonDisabled,
          ]}
          onPress={handleVoicePress}
          disabled={activeMode !== null && activeMode !== 'voice'}
          activeOpacity={0.8}>
          <ThemedText style={styles.buttonText}>
            {activeMode === 'voice' ? '⏹ Stop Recording' : '🎤 Record Voice'}
          </ThemedText>
        </TouchableOpacity>
        {voiceUri && (
          <>
            <ThemedText style={styles.savedLabel} numberOfLines={1}>
              Saved: {voiceUri.split('/').pop()}
            </ThemedText>
            <TouchableOpacity
              style={[styles.button, styles.buttonPlay, playingMode === 'voice' && styles.buttonPlaying]}
              onPress={() => playRecording('voice')}
              activeOpacity={0.8}>
              <ThemedText style={styles.buttonText}>
                {playingMode === 'voice' ? '⏹ Stop Playback' : '▶️ Play Voice'}
              </ThemedText>
            </TouchableOpacity>
          </>
        )}
      </View>

      {activeMode && (
        <ThemedText style={styles.recordingIndicator}>● Recording in progress…</ThemedText>
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 24,
  },
  title: {
    marginBottom: 8,
  },
  card: {
    width: '100%',
    borderRadius: 16,
    padding: 20,
    gap: 10,
    backgroundColor: 'rgba(128,128,128,0.1)',
  },
  description: {
    opacity: 0.6,
    fontSize: 13,
  },
  button: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  buttonIdle: {
    backgroundColor: '#2563EB',
  },
  buttonRecording: {
    backgroundColor: '#DC2626',
  },
  buttonDisabled: {
    backgroundColor: '#6B7280',
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 16,
  },
  savedLabel: {
    fontSize: 12,
    opacity: 0.5,
  },
  recordingIndicator: {
    color: '#DC2626',
    fontWeight: '600',
    fontSize: 14,
  },
  buttonPlay: {
    backgroundColor: '#059669',
  },
  buttonPlaying: {
    backgroundColor: '#D97706',
  },
});
