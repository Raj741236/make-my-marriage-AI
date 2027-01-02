import { traditions } from "../../wedding/schemas/wedding.ts";

type Tradition = keyof typeof traditions;
type Entry = [code: string, name: string, defaultDurationMinutes?: number];
// Suggested starting points. Codes stay stable when a display name changes.
const entries: Record<Tradition, Entry[]> = {
  telugu: [
    ["engagement", "Engagement"],
    ["pellikuthuru", "Pellikuthuru"],
    ["pellikoduku", "Pellikoduku"],
    ["mehendi", "Mehendi"],
    ["haldi", "Haldi Ceremony", 120],
    ["wedding", "Wedding Ceremony", 180],
    ["reception", "Reception"],
  ],
  kannada: [
    ["naandi", "Naandi"],
    ["kashi_yatre", "Kashi Yatre"],
    ["dhare_herdu", "Dhare Herdu"],
    ["saptapadi", "Saptapadi"],
    ["wedding", "Wedding Ceremony"],
    ["reception", "Reception"],
  ],
  tamil: [
    ["vratham", "Vratham"],
    ["oonjal", "Oonjal"],
    ["kashi_yatra", "Kashi Yatra"],
    ["muhurtham", "Muhurtham"],
    ["nalangu", "Nalangu"],
    ["reception", "Reception"],
  ],
  north_indian: [
    ["roka", "Roka"],
    ["mehendi", "Mehendi"],
    ["haldi", "Haldi Ceremony"],
    ["sangeet", "Sangeet"],
    ["baraat", "Baraat"],
    ["pheras", "Pheras"],
    ["reception", "Reception"],
  ],
  muslim: [
    ["manjha", "Manjha"],
    ["mehendi", "Mehendi"],
    ["nikah", "Nikah"],
    ["rukhsati", "Rukhsati"],
    ["walima", "Walima"],
  ],
  christian: [
    ["engagement", "Engagement"],
    ["rehearsal_dinner", "Rehearsal dinner"],
    ["wedding", "Wedding Ceremony"],
    ["reception", "Reception"],
  ],
};
export const ceremonyTemplates = (Object.keys(entries) as Tradition[]).map(
  (traditionCode) => ({
    traditionCode,
    name: traditions[traditionCode] + " Wedding",
    isActive: true,
    ceremonies: entries[traditionCode].map(
      ([code, name, defaultDurationMinutes], i) => ({
        code,
        name,
        displayOrder: i + 1,
        ...(defaultDurationMinutes ? { defaultDurationMinutes } : {}),
      }),
    ),
  }),
);
