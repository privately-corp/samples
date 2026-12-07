import React from 'react';
import {
  ActivityIndicator,
  Button,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {WebView} from 'react-native-webview';
import {useVerification} from './src/useVerification';

export default function App() {
  const {state, start, reset} = useVerification();

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <Text style={styles.title}>FaceAssure Demo</Text>

      {state.kind === 'idle' && (
        <View style={styles.center}>
          <Text style={styles.subtitle}>
            Runs the FaceAssure age check in a web view.
          </Text>
          <Button title="Start age check" onPress={start} />
        </View>
      )}

      {state.kind === 'creating' && (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.subtitle}>Requesting token…</Text>
        </View>
      )}

      {state.kind === 'verifying' && (
        <View style={styles.flex}>
          <WebView
            style={styles.flex}
            source={{uri: state.url}}
            // Origins the WebView may load itself; anything else is handed to Linking.openURL.
            // The page uses iframes (about:srcdoc) and blob:/data: URLs (captcha, camera
            // frames), which must stay inside the WebView.
            originWhitelist={['https://*', 'about:*', 'blob:*', 'data:*']}
            javaScriptEnabled
            cacheEnabled={false}
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            // Grants camera access to the page; the OS prompt (NSCameraUsageDescription) still appears once.
            mediaCapturePermissionGrantType="grant"
            webviewDebuggingEnabled
          />
          <Text style={styles.subtitle}>
            The result is sent to your webhook, not to this app.
          </Text>
          <Button title="Close" onPress={reset} />
        </View>
      )}

      {state.kind === 'failed' && (
        <View style={styles.center}>
          <Text style={styles.error}>Something went wrong</Text>
          <Text style={styles.subtitle}>{state.message}</Text>
          <Button title="Try again" onPress={start} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {flex: 1, backgroundColor: '#fff'},
  flex: {flex: 1},
  title: {
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
    paddingVertical: 12,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  subtitle: {color: '#666', textAlign: 'center'},
  error: {fontSize: 17, fontWeight: '600'},
});
