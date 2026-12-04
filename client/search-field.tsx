import { TextInput } from "@getpaseo/plugin/client/ui";
import { useState, type ComponentProps } from "react";
import { StyleSheet } from "react-native";
import type { SearchColors } from "./theme.ts";

export function SearchField({ colors, height, style, ...props }: ComponentProps<typeof TextInput> & {
  colors: SearchColors;
  height: number;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      selectionColor={colors.selected}
      placeholderTextColor={colors.foregroundMuted}
      onFocus={(event) => {
        setFocused(true);
        props.onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        props.onBlur?.(event);
      }}
      style={[
        styles.field,
        {
          minHeight: height,
          color: colors.foreground,
          backgroundColor: colors.control,
          borderColor: focused ? colors.foregroundMuted : colors.border,
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 7,
    paddingVertical: 2,
    fontSize: 12,
    outlineWidth: 0,
  },
});
