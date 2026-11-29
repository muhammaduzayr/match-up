// components/ui/Text.tsx
// Text and TextInput that follow the theme, so nothing turns black-on-black.
import React, { createContext, useContext } from "react";
import {
  Text as RNText,
  TextInput as RNTextInput,
  TextProps,
  TextInputProps,
} from "react-native";
import { fonts, useTheme } from "../../theme";

const InsideText = createContext(false);

export function Text({ style, ...props }: TextProps) {
  const C = useTheme();
  // nested text keeps its parent's colour and font
  const nested = useContext(InsideText);
  return (
    <InsideText.Provider value={true}>
      <RNText
        {...props}
        style={nested ? style : [{ color: C.text, fontFamily: fonts.regular }, style]}
      />
    </InsideText.Provider>
  );
}

export function TextInput({ style, ...props }: TextInputProps) {
  const C = useTheme();
  return (
    <RNTextInput
      placeholderTextColor={C.dim}
      selectionColor={C.accent}
      keyboardAppearance={C.mode}
      {...props}
      style={[{ color: C.text, fontFamily: fonts.regular }, style]}
    />
  );
}
