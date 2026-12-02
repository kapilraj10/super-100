import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Colors } from "@constants/Colors";
import type { PlaybackPreferences } from "@utils/playbackPreferences";

export type VideoSettingOption = { id: string; label: string };
type PlaybackRate = PlaybackPreferences["playbackRate"];
type SettingsPage =
  | "main"
  | "speed"
  | "quality"
  | "audio"
  | "subtitles"
  | "preferences";

type Props = {
  visible: boolean;
  onClose: () => void;
  playbackRate: number;
  playbackRates: PlaybackRate[];
  onPlaybackRateChange: (rate: PlaybackRate) => void;
  quality: string;
  qualityOptions: VideoSettingOption[];
  adaptiveQuality: boolean;
  onQualityChange: (quality: string) => void;
  onAutoQualityChange: () => void;
  audioOptions: VideoSettingOption[];
  selectedAudio: string | null;
  onAudioChange: (id: string) => void;
  volume: number;
  muted: boolean;
  onVolumeChange: (volume: number) => void;
  onMutedChange: (muted: boolean) => void;
  subtitles: VideoSettingOption[];
  selectedSubtitle: string | null;
  onSubtitleChange: (id: string | null) => void;
  syncAcrossDevices: boolean;
  onSyncChange: () => void;
  preferencesStatus: string;
  availableVideoTracks: string;
};

const pageTitles: Record<SettingsPage, string> = {
  main: "Video settings",
  speed: "Playback speed",
  quality: "Video quality",
  audio: "Audio settings",
  subtitles: "Subtitles / captions",
  preferences: "Playback preferences",
};

const VideoSettingsSheet = ({
  visible,
  onClose,
  playbackRate,
  playbackRates,
  onPlaybackRateChange,
  quality,
  qualityOptions,
  adaptiveQuality,
  onQualityChange,
  onAutoQualityChange,
  audioOptions,
  selectedAudio,
  onAudioChange,
  volume,
  muted,
  onVolumeChange,
  onMutedChange,
  subtitles,
  selectedSubtitle,
  onSubtitleChange,
  syncAcrossDevices,
  onSyncChange,
  preferencesStatus,
  availableVideoTracks,
}: Props) => {
  const [page, setPage] = useState<SettingsPage>("main");
  const insets = useSafeAreaInsets();

  const close = () => {
    setPage("main");
    onClose();
  };

  const option = (label: string, value: string, next: SettingsPage) => (
    <Pressable
      style={styles.row}
      onPress={() => setPage(next)}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
    >
      <Text style={styles.rowLabel}>{label}</Text>
      <View style={styles.rowValue}>
        <Text style={styles.valueText} numberOfLines={1}>{value}</Text>
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </View>
    </Pressable>
  );

  const choice = (
    item: VideoSettingOption,
    active: boolean,
    onPress: () => void,
  ) => (
    <Pressable
      key={item.id}
      style={styles.choiceRow}
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.rowLabel, active && styles.activeText]}>{item.label}</Text>
      {active ? <Ionicons name="checkmark" size={18} color={Colors.primary} /> : null}
    </Pressable>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
          onPress={() => undefined}
          accessibilityViewIsModal
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            {page !== "main" ? (
              <Pressable
                onPress={() => setPage("main")}
                style={styles.headerButton}
                accessibilityRole="button"
                accessibilityLabel="Back to video settings"
              >
                <Ionicons name="arrow-back" size={20} color={Colors.textPrimary} />
              </Pressable>
            ) : <View style={styles.headerButton} />}
            <Text style={styles.title}>{pageTitles[page]}</Text>
            <Pressable
              onPress={close}
              style={styles.headerButton}
              accessibilityRole="button"
              accessibilityLabel="Close video settings"
            >
              <Ionicons name="close" size={21} color={Colors.textPrimary} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.content}
            contentContainerStyle={styles.contentInner}
            showsVerticalScrollIndicator={false}
          >
            {page === "main" ? (
              <>
                {option("Playback speed", `${playbackRate === 1 ? "Normal" : `${playbackRate}x`}`, "speed")}
                {option(
                  "Video quality",
                  qualityOptions.find((item) => item.id === quality)?.label ?? "Auto",
                  "quality",
                )}
                <Pressable
                  style={[
                    styles.row,
                    (!adaptiveQuality || qualityOptions.length <= 1) &&
                      styles.disabledRow,
                  ]}
                  disabled={!adaptiveQuality || qualityOptions.length <= 1}
                  onPress={onAutoQualityChange}
                  accessibilityRole="switch"
                  accessibilityState={{
                    checked: quality === "auto",
                    disabled: !adaptiveQuality || qualityOptions.length <= 1,
                  }}
                >
                  <Text style={styles.rowLabel}>Auto quality</Text>
                  <Text style={styles.valueText}>
                    {adaptiveQuality
                      ? quality === "auto" ? "On" : "Off"
                      : "Managed by source"}
                  </Text>
                </Pressable>
                {option("Audio settings", selectedAudio
                  ? audioOptions.find((item) => item.id === selectedAudio)?.label ?? "Track"
                  : muted ? "Muted" : "Default", "audio")}
                {option("Subtitles / captions", selectedSubtitle
                  ? subtitles.find((item) => item.id === selectedSubtitle)?.label ?? "On"
                  : "Off", "subtitles")}
                {option(
                  "Playback preferences",
                  syncAcrossDevices ? "Account sync" : "This device",
                  "preferences",
                )}
              </>
            ) : null}

            {page === "speed" ? playbackRates.map((rate) => {
              const label = rate === 1 ? "Normal" : `${rate}x`;
              return choice(
                { id: String(rate), label },
                Math.abs(rate - playbackRate) < 0.001,
                () => onPlaybackRateChange(rate),
              );
            }) : null}

            {page === "quality" ? (
              <>
                {qualityOptions.map((item) =>
                  choice(item, item.id === quality, () => onQualityChange(item.id)),
                )}
                {adaptiveQuality && availableVideoTracks ? (
                  <Text style={styles.helpText}>
                    Adaptive stream tracks: {availableVideoTracks}. The player selects a
                    suitable track automatically.
                  </Text>
                ) : null}
                {qualityOptions.length <= 1 ? (
                  <Text style={styles.helpText}>
                    This source does not expose additional selectable resolutions.
                  </Text>
                ) : null}
              </>
            ) : null}

            {page === "audio" ? (
              <>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Volume</Text>
                  <View style={styles.volumeControls}>
                    <Pressable
                      style={styles.volumeButton}
                      onPress={() => onVolumeChange(Math.max(0, volume - 0.1))}
                      accessibilityLabel="Decrease volume"
                    >
                      <Ionicons name="remove" size={18} color={Colors.textPrimary} />
                    </Pressable>
                    <Text style={styles.valueText}>{Math.round(volume * 100)}%</Text>
                    <Pressable
                      style={styles.volumeButton}
                      onPress={() => onVolumeChange(Math.min(1, volume + 0.1))}
                      accessibilityLabel="Increase volume"
                    >
                      <Ionicons name="add" size={18} color={Colors.textPrimary} />
                    </Pressable>
                  </View>
                </View>
                <Pressable
                  style={styles.row}
                  onPress={() => onMutedChange(!muted)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: muted }}
                >
                  <Text style={styles.rowLabel}>Mute</Text>
                  <Text style={styles.valueText}>{muted ? "On" : "Off"}</Text>
                </Pressable>
                {audioOptions.length ? audioOptions.map((item) =>
                  choice(item, item.id === selectedAudio, () => onAudioChange(item.id)),
                ) : (
                  <Text style={styles.helpText}>
                    This video has no alternative audio tracks.
                  </Text>
                )}
              </>
            ) : null}

            {page === "subtitles" ? (
              <>
                {choice(
                  { id: "off", label: "Off" },
                  selectedSubtitle === null,
                  () => onSubtitleChange(null),
                )}
                {subtitles.map((item) =>
                  choice(item, item.id === selectedSubtitle, () => onSubtitleChange(item.id)),
                )}
                {!subtitles.length ? (
                  <Text style={styles.helpText}>
                    This video has no available subtitle or caption tracks.
                  </Text>
                ) : null}
              </>
            ) : null}

            {page === "preferences" ? (
              <>
                <Pressable
                  style={styles.row}
                  onPress={onSyncChange}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: syncAcrossDevices }}
                >
                  <Text style={styles.rowLabel}>Sync across devices</Text>
                  <Text style={styles.valueText}>{syncAcrossDevices ? "On" : "Off"}</Text>
                </Pressable>
                <Text style={styles.helpText}>{preferencesStatus}</Text>
              </>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export default VideoSettingsSheet;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(4, 17, 33, 0.6)",
  },
  sheet: {
    maxHeight: "86%",
    backgroundColor: Colors.background,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 18,
    paddingTop: 10,
  },
  handle: {
    width: 38,
    height: 4,
    alignSelf: "center",
    borderRadius: 4,
    backgroundColor: Colors.chipBackground,
    marginBottom: 8,
  },
  header: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.chipBackground,
  },
  headerButton: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Raleway_700Bold",
    fontSize: 16,
    color: Colors.textPrimary,
  },
  content: {
    flexGrow: 0,
  },
  contentInner: {
    paddingTop: 6,
    paddingBottom: 16,
  },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.chipBackground,
  },
  disabledRow: {
    opacity: 0.65,
  },
  rowLabel: {
    flex: 1,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  rowValue: {
    maxWidth: "56%",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  valueText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13,
    color: Colors.textMuted,
  },
  choiceRow: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.chipBackground,
  },
  activeText: {
    color: Colors.primary,
  },
  helpText: {
    paddingHorizontal: 8,
    paddingVertical: 12,
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    lineHeight: 18,
    color: Colors.textMuted,
  },
  volumeControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  volumeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.chipBackground,
  },
});
