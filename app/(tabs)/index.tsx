import { Audio } from 'expo-av';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';

// Replace this with your actual transcription API endpoint
// const TRANSCRIPTION_API_URL = 'https://your-api-server.com/transcribe';
const TRANSCRIPTION_API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://linhnguyen.dev/api_transcribe/';
const API_KEY = process.env.EXPO_PUBLIC_API_KEY ?? '';

// Replace with your paragraph API endpoint
const PARAGRAPH_API_URL =  process.env.EXPO_PUBLIC_PARAGRAPH_API_URL || 'https://linhnguyen.dev/api/paragraph_generate/';

type RecordingMode = 'ambient' | 'voice' | null;
type PlayingMode = 'ambient' | 'voice' | null;

export default function HomeScreen() {
  const [activeMode, setActiveMode] = useState<RecordingMode>(null);
  const [ambientUri, setAmbientUri] = useState<string | null>(null);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [playingMode, setPlayingMode] = useState<PlayingMode>(null);
  const [ambientTranscript, setAmbientTranscript] = useState<string | null>(null);
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const [transcribingMode, setTranscribingMode] = useState<'ambient' | 'voice' | null>(null);
  const [paragraphText, setParagraphText] = useState('');
  const [loadingParagraph, setLoadingParagraph] = useState(false);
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

  async function loadParagraph() {
    if (!paragraphText.trim()) {
      Alert.alert('Empty prompt', 'Please enter a prompt before sending.');
      return;
    }
    setLoadingParagraph(true);
    try {
      const response = await fetch(PARAGRAPH_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Api-Key': API_KEY },
        body: JSON.stringify({ prompt: paragraphText }),
      });
      if (!response.ok) throw new Error(`Server responded with ${response.status}`);
      const data = await response.json();
      const text = data.result ?? data.text ?? data.paragraph ?? data.content ?? JSON.stringify(data);
      setParagraphText(text);
    } catch (err: any) {
      Alert.alert('Failed to load text', err.message);
    } finally {
      setLoadingParagraph(false);
    }
  }

  async function transcribeAudio(mode: 'ambient' | 'voice') {
    const uri = mode === 'ambient' ? ambientUri : voiceUri;
    if (!uri) return;

    if (TRANSCRIPTION_API_URL.includes('your-api-server')) {
      Alert.alert('API not configured', 'Please set TRANSCRIPTION_API_URL in index.tsx to your server address.');
      return;
    }

    setTranscribingMode(mode);
    try {
      const formData = new FormData();
      formData.append('audio', { uri, type: 'audio/m4a', name: 'recording.m4a' } as any);

      const response = await fetch(TRANSCRIPTION_API_URL, {
        method: 'POST',
        headers: { 'X-Api-Key': API_KEY },
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Server responded with ${response.status}`);
      }

      const data = await response.json();
      const text = data.text ?? data.transcript ?? data.result ?? JSON.stringify(data);

      if (mode === 'ambient') {
        setAmbientTranscript(text);
      } else {
        setVoiceTranscript(text);
      }
    } catch (err: any) {
      Alert.alert('Transcription failed', err.message);
    } finally {
      setTranscribingMode(null);
    }
  }

  return (
    <ThemedView style={styles.container}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
      <ThemedText type="title" style={styles.title}>
        Recorder
      </ThemedText>

      {/* Text Input Card */}
      <View style={styles.card}>
        <ThemedText type="subtitle">Text</ThemedText>
        <TextInput
          style={styles.paragraphInput}
          value={paragraphText}
          onChangeText={setParagraphText}
          multiline
          textAlignVertical="top"
          placeholder="Type or load text from API…"
        />
        <TouchableOpacity
          style={[styles.button, styles.buttonIdle, (loadingParagraph || !paragraphText.trim()) && styles.buttonDisabled]}
          onPress={loadParagraph}
          disabled={loadingParagraph || !paragraphText.trim()}
          activeOpacity={0.8}>
          <ThemedText style={styles.buttonText}>
            {loadingParagraph ? '⏳ Loading…' : '☁️ Load from API'}
          </ThemedText>
        </TouchableOpacity>
      </View>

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
            <TouchableOpacity
              style={[styles.button, styles.buttonTranscribe, transcribingMode !== null && styles.buttonDisabled]}
              onPress={() => transcribeAudio('ambient')}
              disabled={transcribingMode !== null}
              activeOpacity={0.8}>
              <ThemedText style={styles.buttonText}>
                {transcribingMode === 'ambient' ? '⏳ Transcribing…' : '📝 Transcribe'}
              </ThemedText>
            </TouchableOpacity>
            {ambientTranscript !== null && (
              <View style={styles.transcriptContainer}>
                <ThemedText style={styles.transcriptLabel}>Transcript</ThemedText>
                <TextInput
                  style={styles.transcriptInput}
                  value={ambientTranscript}
                  onChangeText={setAmbientTranscript}
                  multiline
                  textAlignVertical="top"
                  placeholder="Transcript will appear here…"
                />
              </View>
            )}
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
            <TouchableOpacity
              style={[styles.button, styles.buttonTranscribe, transcribingMode !== null && styles.buttonDisabled]}
              onPress={() => transcribeAudio('voice')}
              disabled={transcribingMode !== null}
              activeOpacity={0.8}>
              <ThemedText style={styles.buttonText}>
                {transcribingMode === 'voice' ? '⏳ Transcribing…' : '📝 Transcribe'}
              </ThemedText>
            </TouchableOpacity>
            {voiceTranscript !== null && (
              <View style={styles.transcriptContainer}>
                <ThemedText style={styles.transcriptLabel}>Transcript</ThemedText>
                <TextInput
                  style={styles.transcriptInput}
                  value={voiceTranscript}
                  onChangeText={setVoiceTranscript}
                  multiline
                  textAlignVertical="top"
                  placeholder="Transcript will appear here…"
                />
              </View>
            )}
          </>
        )}
      </View>

      {activeMode && (
        <ThemedText style={styles.recordingIndicator}>● Recording in progress…</ThemedText>
      )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    alignItems: 'center',
    padding: 24,
    gap: 24,
    paddingBottom: 48,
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
  buttonTranscribe: {
    backgroundColor: '#7C3AED',
  },
  transcriptContainer: {
    marginTop: 4,
    gap: 6,
  },
  transcriptLabel: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  paragraphInput: {
    minHeight: 100,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.3)',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    lineHeight: 22,
  },
  transcriptInput: {
    minHeight: 100,
    maxHeight: 200,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.3)',
    borderRadius: 8,
    padding: 10,
    fontSize: 14,
    lineHeight: 22,
    color: '#111',
  },
});
