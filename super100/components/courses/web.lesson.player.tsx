import { WEB_APP_URL } from "@constants/zoom";
import React, { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

// Plays lessons that expo-video can't: VdoCipher (Widevine DRM — only its own
// player can decrypt it) and YouTube. Both are loaded in an iframe so the page
// has a real https origin (YouTube refuses embeds without a referrer) and so
// we can relay playback position back to React Native for progress tracking.

export type WebLessonSource =
  | { kind: "vdocipher"; otp: string; playbackInfo: string }
  | { kind: "youtube"; videoId: string };

// same custom player skin the web app uses
const VDOCIPHER_PLAYER_ID = "3thUX4gz2Z2U5DvN";

type Props = {
  source: WebLessonSource;
  startAt?: number;
  onTime?: (seconds: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
};

const shell = (body: string) => `<!doctype html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}
iframe,#yt{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
</head><body>${body}
<script>
  function post(msg){ window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }
  // set by each player below; called from React Native for the ±10s buttons
  window.__seekBy = function(){};
</script>
</body></html>`;

const vdoCipherHtml = (otp: string, playbackInfo: string, startAt: number) =>
  shell(`
<iframe id="vdo" allow="encrypted-media; autoplay; fullscreen" allowfullscreen
  src="https://player.vdocipher.com/v2/?otp=${encodeURIComponent(otp)}&playbackInfo=${encodeURIComponent(playbackInfo)}&player=${VDOCIPHER_PLAYER_ID}&autoplay=true"></iframe>
<script src="https://player.vdocipher.com/v2/api.js"></script>
<script>
  (function(){
    try {
      var player = VdoPlayer.getInstance(document.getElementById('vdo'));
      var seeked = false;
      window.__seekBy = function(d){
        var v = player.video;
        v.currentTime = Math.min(Math.max(v.currentTime + d, 0), v.duration || Infinity);
      };
      player.video.addEventListener('loadedmetadata', function(){
        if (!seeked && ${startAt} > 0) { seeked = true; player.video.currentTime = ${startAt}; }
      });
      player.video.addEventListener('timeupdate', function(){ post({ type: 'time', t: player.video.currentTime }); });
      player.video.addEventListener('ended', function(){ post({ type: 'ended' }); });
    } catch (e) {
      // player still works without the API — only progress sync is lost
    }
  })();
</script>`);

const youTubeHtml = (videoId: string, startAt: number) =>
  shell(`
<div id="yt"></div>
<script src="https://www.youtube.com/iframe_api"></script>
<script>
  var yt, timer;
  function onYouTubeIframeAPIReady(){
    yt = new YT.Player('yt', {
      videoId: '${videoId}',
      // fs: 0 — fullscreen is handled by the app (landscape), not the iframe
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1, autoplay: 1, fs: 0, iv_load_policy: 3, start: ${Math.floor(startAt)} },
      events: {
        onReady: function(){
          window.__seekBy = function(d){
            var t = yt.getCurrentTime() + d, dur = yt.getDuration() || Infinity;
            yt.seekTo(Math.min(Math.max(t, 0), dur), true);
          };
        },
        onStateChange: function(e){
          if (e.data === YT.PlayerState.ENDED) post({ type: 'ended' });
          clearInterval(timer);
          if (e.data === YT.PlayerState.PLAYING) {
            timer = setInterval(function(){ post({ type: 'time', t: yt.getCurrentTime() }); }, 5000);
          }
        },
        onError: function(e){ post({ type: 'error', message: 'YouTube error ' + e.data }); }
      }
    });
  }
</script>`);

export type WebLessonPlayerHandle = { seekBy: (seconds: number) => void };

const WebLessonPlayer = forwardRef<WebLessonPlayerHandle, Props>(function WebLessonPlayer(
  { source, startAt = 0, onTime, onEnded, onError },
  ref,
) {
  const webRef = useRef<any>(null);
  useImperativeHandle(ref, () => ({
    seekBy: (seconds) =>
      webRef.current?.injectJavaScript(`window.__seekBy && window.__seekBy(${Number(seconds)}); true;`),
  }));

  // build once per source — rebuilding would reload the player mid-playback
  const html = useMemo(
    () =>
      source.kind === "vdocipher"
        ? vdoCipherHtml(source.otp, source.playbackInfo, startAt)
        : youTubeHtml(source.videoId, startAt),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source],
  );

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === "time" && typeof msg.t === "number") onTime?.(msg.t);
      else if (msg.type === "ended") onEnded?.();
      else if (msg.type === "error") onError?.(String(msg.message));
    } catch {
      // ignore messages that aren't ours
    }
  };

  return (
    <View style={styles.wrap}>
      <WebView
        ref={webRef}
        style={styles.web}
        originWhitelist={["*"]}
        source={{ html, baseUrl: WEB_APP_URL }}
        javaScriptEnabled
        domStorageEnabled
        allowsFullscreenVideo
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        // VdoCipher needs third-party cookies + EME (Widevine) inside the iframe
        thirdPartyCookiesEnabled
        sharedCookiesEnabled
        setSupportMultipleWindows={false}
        onMessage={onMessage}
        onError={(e) => onError?.(e.nativeEvent.description || "Could not load the video player.")}
      />
    </View>
  );
});

export default WebLessonPlayer;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: "#000" },
  web: { flex: 1, backgroundColor: "#000" },
});
