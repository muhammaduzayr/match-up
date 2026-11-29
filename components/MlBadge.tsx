// components/MlBadge.tsx
import React from "react";
import { useTheme } from "../theme";
import { Text } from "./ui/Text";
import { getMlBadge } from "../utils/mlVerification";

export function MlBadge({ profile }: { profile?: Parameters<typeof getMlBadge>[0] }) {
  const C = useTheme();
  const level = getMlBadge(profile);
  const label =
    level === "owner" ? "Owner verified" : level === "screenshot" ? "Screenshot checked" : "Not verified";

  return (
    <Text style={{ color: level ? C.success : C.warn, marginTop: 4, fontSize: 12 }}>{label}</Text>
  );
}
