import React from "react";
import { Modal, StyleSheet, View } from "react-native";
import { Sheet } from "../ui/Sheet";
import { UiText } from "../ui/Text";
import { color, space } from "../ui/theme";

export type Notice = { title: string; body: string };

type Props = {
  visible: boolean;
  /** One or more notices, each under its own heading, with one OK for them all. */
  notices: readonly Notice[];
  /** A warning is drawn heavier than a notice: it carries the kit's info mark. */
  tone?: "notice" | "warning";
  /** OK, or the back button. */
  onOk: () => void;
};

/** A docked paper sheet with one OK pill, over whatever screen is showing, on the kit's ink scrim. */
export function NoticeModal({ visible, notices, tone = "notice", onOk }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onOk}>
      <View style={styles.scrim} accessibilityViewIsModal>
        <Sheet icon={tone === "warning" ? "info" : undefined} primary={{ label: "OK", onPress: onOk }}>
          <View accessibilityRole="alert" style={styles.notices}>
            {notices.map(({ title, body }) => (
              <View key={title} style={styles.notice}>
                <UiText variant="headline" accessibilityRole="header">
                  {title}
                </UiText>
                <UiText variant="body">{body}</UiText>
              </View>
            ))}
          </View>
        </Sheet>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: color.scrim },
  notices: { gap: space.xl, paddingTop: space.md },
  notice: { gap: space.sm },
});
