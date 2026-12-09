import { WEB_APP_URL } from "@constants/zoom";
import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";

// Plays lessons that expo-video can't: VdoCipher (Widevine DRM — only its own
// player can decrypt it) and YouTube. Both are loaded in an iframe so the page
// has a real https origin (YouTube refuses embeds without a referrer) and so
// we can relay playback position back to React Native for progress tracking.

export type WebLessonSource =
  | { kind: "vdocipher"; otp: string; playbackInfo: string }
  | { kind: "youtube"; videoId: string };

export type WebLessonTrack = { id: string; label: string };
export type WebLessonCapabilities = {
  rates: number[];
  qualities: WebLessonTrack[];
  audioTracks: WebLessonTrack[];
  subtitles: WebLessonTrack[];
  adaptiveQuality: boolean;
};

// same custom player skin the web app uses
const VDOCIPHER_PLAYER_ID = "3thUX4gz2Z2U5DvN";

type Props = {
  source: WebLessonSource;
  startAt?: number;
  playbackRate?: number;
  volume?: number;
  muted?: boolean;
  onTime?: (seconds: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
  onCapabilities?: (capabilities: WebLessonCapabilities) => void;
};

const shell = (body: string, initialPlaybackRate: number) => `<!doctype html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}
iframe,#yt{position:absolute;inset:0;width:100%;height:100%;border:0}</style>
</head><body>${body}
<script>
  function post(msg){ window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }
  window.__pendingRate = ${initialPlaybackRate};
  window.__seekBy = function(){};
  window.__setPlaybackRate = function(rate){ window.__pendingRate = rate; };
</script>
</body></html>`;

const vdoCipherHtml = (
  otp: string,
  playbackInfo: string,
  startAt: number,
  playbackRate: number
) =>
  shell(`
<iframe id="vdo" allow="encrypted-media; autoplay; fullscreen" allowfullscreen
  src="https://player.vdocipher.com/v2/?otp=${encodeURIComponent(otp)}&playbackInfo=${encodeURIComponent(playbackInfo)}&player=${VDOCIPHER_PLAYER_ID}&autoplay=true"></iframe>
<script src="https://player.vdocipher.com/v2/api.js"></script>
<script>
  (function(){
    try {
      var player = VdoPlayer.getInstance(document.getElementById('vdo'));
      var seeked = false;
      var video = player.video;
      video.preservesPitch = true;
      function tracks(list, type){
        if (!list) return [];
        return Array.from({length:list.length}, function(_, index){
          var track = list[index];
          return { id:String(index), label:track.label || track.language || type + ' ' + (index + 1) };
        });
      }
      function publishCapabilities(){
        post({
          type:'capabilities',
          capabilities:{
            rates:[0.25,0.5,0.75,1,1.25,1.5,1.75,2],
            qualities:[{ id:'auto', label:video.videoHeight ? video.videoHeight + 'p (original)' : 'Original' }],
            audioTracks:tracks(video.audioTracks, 'Audio'),
            subtitles:tracks(video.textTracks, 'Caption'),
            adaptiveQuality:false
          }
        });
      }
      window.__seekBy = function(d){
        var v = video;
        v.currentTime = Math.min(Math.max(v.currentTime + d, 0), v.duration || Infinity);
      };
      window.__setPlaybackRate = function(rate){ window.__pendingRate = rate; video.playbackRate = rate; };
      window.__setQuality = function(){};
      window.__setVolume = function(value){ video.volume = value; };
      window.__setMuted = function(value){ video.muted = value; };
      window.__setAudioTrack = function(id){
        if (!video.audioTracks) return;
        for (var i = 0; i < video.audioTracks.length; i++) video.audioTracks[i].enabled = String(i) === id;
      };
      window.__setSubtitleTrack = function(id){
        for (var i = 0; i < video.textTracks.length; i++) video.textTracks[i].mode = String(i) === id ? 'showing' : 'disabled';
      };
      video.addEventListener('loadedmetadata', function(){
        video.playbackRate = window.__pendingRate || ${playbackRate};
        if (!seeked && ${startAt} > 0) { seeked = true; video.currentTime = ${startAt}; }
        publishCapabilities();
      });
      video.addEventListener('timeupdate', function(){ post({ type: 'time', t: video.currentTime }); });
      video.addEventListener('ended', function(){ post({ type: 'ended' }); });
      video.addEventListener('error', function(){
        var err = video.error;
        var code = err && err.code;
        var msg = code === 3
          ? 'This video could not be decoded on this device.'
          : code === 4
            ? 'This video format is not supported on this device.'
            : 'Video playback failed.';
        post({ type:'error', message: msg, code: code || 0 });
      });
      video.addEventListener('loadeddata', publishCapabilities);
    } catch (e) {
      post({ type:'error', message:'Video settings could not be connected.' });
    }
  })();
</script>`, playbackRate);

const youTubeHtml = (videoId: string, startAt: number, playbackRate: number) =>
  shell(`
<div id="yt"></div>
<script src="https://www.youtube.com/iframe_api"></script>
<script>
  var yt, timer;
  var captionTracks = function(){
    try { return yt.getOption('captions', 'tracklist') || []; } catch(e) { return []; }
  };
  var qualityLabels = {
    hd2160:'2160p', hd1440:'1440p', hd1080:'1080p Full HD',
    hd720:'720p HD', large:'480p', medium:'360p', small:'240p', tiny:'144p'
  };
  function publishCapabilities(){
    if (!yt) return;
    var levels = yt.getAvailableQualityLevels ? yt.getAvailableQualityLevels() : [];
    var captions = captionTracks();
    post({
      type:'capabilities',
      capabilities:{
        rates:(yt.getAvailablePlaybackRates ? yt.getAvailablePlaybackRates() : [1]).filter(function(rate){
          return [0.25,0.5,0.75,1,1.25,1.5,1.75,2].indexOf(rate) !== -1;
        }),
        qualities:[{id:'auto',label:'Auto'}].concat(levels.filter(function(level){return level !== 'auto';}).map(function(level){
          return {id:level,label:qualityLabels[level] || level};
        })),
        audioTracks:[],
        subtitles:captions.map(function(track,index){
          return {id:String(index),label:track.languageName || track.languageCode || 'Caption ' + (index + 1)};
        }),
        adaptiveQuality:true
      }
    });
  }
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
          window.__setPlaybackRate = function(rate){ window.__pendingRate = rate; if (yt) yt.setPlaybackRate(rate); };
          window.__setQuality = function(id){ yt.setPlaybackQuality(id); };
          window.__setVolume = function(value){ yt.setVolume(Math.round(value * 100)); };
          window.__setMuted = function(value){ value ? yt.mute() : yt.unMute(); };
          window.__setAudioTrack = function(){};
          window.__setSubtitleTrack = function(id){
            yt.loadModule('captions');
            var tracks = captionTracks();
            yt.setOption('captions', 'track', id === null ? {} : (tracks[Number(id)] || {}));
          };
          yt.setPlaybackRate(window.__pendingRate || ${playbackRate});
          yt.loadModule('captions');
          publishCapabilities();
          setTimeout(publishCapabilities, 500);
        },
        onStateChange: function(e){
          if (e.data === YT.PlayerState.ENDED) post({ type: 'ended' });
          publishCapabilities();
          clearInterval(timer);
          if (e.data === YT.PlayerState.PLAYING) {
            timer = setInterval(function(){ post({ type: 'time', t: yt.getCurrentTime() }); }, 5000);
          }
        },
        onError: function(e){ post({ type: 'error', message: 'YouTube error ' + e.data, code: e.data }); }
      }
    });
  }
</script>`, playbackRate);

export type WebLessonPlayerHandle = {
  seekBy: (seconds: number) => void;
  setPlaybackRate: (rate: number) => void;
  setQuality: (id: string) => void;
  setAudioTrack: (id: string) => void;
  setSubtitleTrack: (id: string | null) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
};

const WebLessonPlayer = forwardRef<WebLessonPlayerHandle, Props>(function WebLessonPlayer(
  {
    source,
    startAt = 0,
    playbackRate = 1,
    volume = 1,
    muted = false,
    onTime,
    onEnded,
    onError,
    onCapabilities,
  },
  ref,
) {
  const webRef = useRef<any>(null);
  useImperativeHandle(ref, () => ({
    seekBy: (seconds) =>
      webRef.current?.injectJavaScript(`window.__seekBy && window.__seekBy(${Number(seconds)}); true;`),
    setPlaybackRate: (rate) =>
      webRef.current?.injectJavaScript(`window.__setPlaybackRate && window.__setPlaybackRate(${Number(rate)}); true;`),
    setQuality: (id) =>
      webRef.current?.injectJavaScript(`window.__setQuality && window.__setQuality(${JSON.stringify(id)}); true;`),
    setAudioTrack: (id) =>
      webRef.current?.injectJavaScript(`window.__setAudioTrack && window.__setAudioTrack(${JSON.stringify(id)}); true;`),
    setSubtitleTrack: (id) =>
      webRef.current?.injectJavaScript(`window.__setSubtitleTrack && window.__setSubtitleTrack(${JSON.stringify(id)}); true;`),
    setVolume: (volume) =>
      webRef.current?.injectJavaScript(`window.__setVolume && window.__setVolume(${Number(volume)}); true;`),
    setMuted: (muted) =>
      webRef.current?.injectJavaScript(`window.__setMuted && window.__setMuted(${Boolean(muted)}); true;`),
  }));

  useEffect(() => {
    webRef.current?.injectJavaScript(
      `window.__setPlaybackRate && window.__setPlaybackRate(${Number(playbackRate)}); true;`,
    );
  }, [playbackRate]);

  useEffect(() => {
    webRef.current?.injectJavaScript(
      `window.__setVolume && window.__setVolume(${Number(volume)}); window.__setMuted && window.__setMuted(${Boolean(muted)}); true;`,
    );
  }, [muted, volume]);

  // build once per source — rebuilding would reload the player mid-playback
  const html = useMemo(
    () =>
      source.kind === "vdocipher"
        ? vdoCipherHtml(source.otp, source.playbackInfo, startAt, playbackRate)
        : youTubeHtml(source.videoId, startAt, playbackRate),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [source],
  );

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === "time" && typeof msg.t === "number") onTime?.(msg.t);
      else if (msg.type === "ended") onEnded?.();
      else if (msg.type === "error") onError?.(String(msg.message));
      else if (msg.type === "capabilities" && msg.capabilities) {
        onCapabilities?.(msg.capabilities as WebLessonCapabilities);
      }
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
        onLoadEnd={() =>
          webRef.current?.injectJavaScript(
            `window.__setPlaybackRate && window.__setPlaybackRate(${Number(playbackRate)}); window.__setVolume && window.__setVolume(${Number(volume)}); window.__setMuted && window.__setMuted(${Boolean(muted)}); true;`,
          )
        }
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
