import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, type View } from "react-native";
import { searchFonts, type SearchColors } from "./theme.ts";
import { bindTooltip } from "./web.ts";

type ButtonState = { checked: boolean } | { expanded: boolean };
type ButtonContent = { icon: string } | { text: string };

export function SearchButton({ colors, height, label, state, onPress, ...content }: {
  colors: SearchColors;
  height: number;
  label: string;
  state: ButtonState;
  onPress(): void;
} & ButtonContent) {
  const button = useRef<View>(null);
  const [hovered, setHovered] = useState(false);
  const selected = "checked" in state ? state.checked : state.expanded;
  const color = selected || hovered ? colors.foreground : colors.foregroundMuted;
  useEffect(() => bindTooltip(button.current, label, colors), [label, colors]);

  return (
    <Pressable
      ref={button}
      accessibilityRole={"checked" in state ? "checkbox" : "button"}
      accessibilityLabel={label}
      aria-checked={"checked" in state ? state.checked : undefined}
      aria-expanded={"expanded" in state ? state.expanded : undefined}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={({ pressed }) => [
        styles.button,
        {
          height,
          minWidth: height,
          paddingHorizontal: "icon" in content ? 0 : 8,
          backgroundColor: selected || pressed ? colors.selected : hovered ? colors.hover : "transparent",
          outlineColor: colors.foregroundMuted,
        },
      ]}
    >
      {"icon" in content
        ? <Icon name={content.icon} size={16} color={color} />
        : <Text {...searchFonts.label} style={[styles.label, { color }]}>{content.text}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 4, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 12, fontWeight: "600" },
});
