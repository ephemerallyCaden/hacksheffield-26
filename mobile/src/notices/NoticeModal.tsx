import React from "react";
import { Button, Modal, StyleSheet, Text, View } from "react-native";
import mapPalette from "../../../design/map/map-style.json";

const { ink, ramps } = mapPalette;

export type Notice = { title: string; body: string };

type Props = {
  visible: boolean;
  /** One or more notices, each under its own heading, with one OK for them all. */
  notices: readonly Notice[];
  /** A warning is drawn heavier than a notice. */
  tone?: "notice" | "warning";
  /** OK, or the back button. */
  onOk: () => void;
};

/** A plain dialog with one OK button, over whatever screen is showing. */
export function NoticeModal({ visible, notices, tone = "notice", onOk }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onOk}>
      <View style={styles.backdrop}>
        <View style={[styles.card, tone === "warning" && styles.warning]} accessibilityRole="alert">
          {notices.map(({ title, body }) => (
            <View key={title} style={styles.notice}>
              <Text style={styles.title} accessibilityRole="header">
                {title}
              </Text>
              <Text style={styles.body}>{body}</Text>
            </View>
          ))}
          <Button title="OK" onPress={onOk} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: `${ink}80` },
  card: {
    gap: 16,
    padding: 20,
    borderWidth: 2,
    borderColor: ink,
    borderRadius: 8,
    backgroundColor: ramps.render.light,
  },
  warning: { borderWidth: 4, borderColor: ramps.terracotta.base },
  notice: { gap: 16 },
  title: { fontSize: 20, fontWeight: "bold", color: ink },
  body: { fontSize: 16, lineHeight: 22, color: ink },
});
