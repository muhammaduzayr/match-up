// components/TierListCard.tsx
import React from "react";
import {
  View,
  StyleSheet,
  ScrollView,
} from "react-native";
import { Theme, useStyles, useTheme } from "../theme";
import { Text } from "../components/ui/Text";

type TierMap = {
  [tier: string]: string[];
};

interface TierListCardProps {
  tiers: TierMap;
}

const tierOrder = ["SS", "S", "A", "B", "C", "D"];

const tierColors: Record<string, string> = {
  SS: "#FFB400", // gold
  S: "#FF6B6B",  // red
  A: "#AE63FF",  // purple
  B: "#4EA8DE",  // blue
  C: "#6C757D",  // grey
  D: "#ADB5BD",  // light grey
};

const TierListCard: React.FC<TierListCardProps> = ({ tiers }) => {
  const C = useTheme();
  const styles = useStyles(makeStyles);
  return (
    <View style={styles.container}>
      <ScrollView
        style={{ maxHeight: 280 }}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
      >
        {tierOrder.map((tierKey) => {
          const heroes = tiers[tierKey];
          if (!heroes || heroes.length === 0) return null;

          const displayHeroes = heroes.slice(0, 16); // first 16
          const remaining = heroes.length - displayHeroes.length;

          return (
            <View style={styles.tierRow} key={tierKey}>
              <View
                style={[
                  styles.tierBadge,
                  { backgroundColor: tierColors[tierKey] || C.cardAlt },
                ]}
              >
                <Text style={styles.tierBadgeText}>{tierKey}</Text>
              </View>

              <View style={styles.heroList}>
                {displayHeroes.map((hero) => (
                  <View style={styles.heroChip} key={hero}>
                    <Text style={styles.heroChipText}>{hero}</Text>
                  </View>
                ))}

                {remaining > 0 && (
                  <View style={[styles.heroChip, styles.moreChip]}>
                    <Text style={styles.moreChipText}>+{remaining} more</Text>
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
};

const makeStyles = (C: Theme) =>
  StyleSheet.create({
  container: {
    marginTop: 8,
    marginBottom: 4,
    borderRadius: 3,
    backgroundColor: C.accentSoft,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  tierRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  tierBadge: {
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 8,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 40,
  },
  tierBadgeText: {
    color: "#10140F",
    fontFamily: "Barlow_700Bold",
    fontSize: 12,
  },
  heroList: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  heroChip: {
    borderRadius: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: C.accentSoft,
    marginRight: 6,
    marginBottom: 6,
  },
  heroChipText: {
    color: C.text,
    fontSize: 12,
    fontFamily: "Barlow_500Medium",
  },
  moreChip: {
    backgroundColor: C.border,
  },
  moreChipText: {
    color: C.dim,
    fontSize: 12,
    fontFamily: "Barlow_500Medium",
  },
});

export default TierListCard;
