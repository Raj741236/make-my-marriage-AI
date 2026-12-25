export const events = [
  ["Haldi", "Nov 24", "10:00 AM", "Courtyard Lawn"],
  ["Mehendi", "Nov 24", "4:00 PM", "Poolside Terrace"],
  ["Wedding ceremony", "Nov 25", "5:30 PM", "Mandap Pavilion"],
  ["Reception", "Nov 26", "7:30 PM", "Darbar Hall"],
];
export const vendors = [
  ["Palace Courtyard", "Venue", "Udaipur"],
  ["Marigold Studio", "Photography", "Udaipur"],
  ["Gulab & Co.", "Floral design", "Jaipur"],
];
export const guests = [
  ["Sharma family", "All ceremonies", "Confirmed"],
  ["Kapoor family", "Wedding and reception", "Confirmed"],
  ["Rohan and Ananya", "Mehendi, wedding and reception", "Pending"],
];
export const photos = [
  ["ceremony", "The couple exchanging garlands in the courtyard"],
  ["haldi", "Friends celebrating the Haldi ceremony"],
  ["reception", "Candlelit reception table with flowers"],
];

const totalGuests = 350;
const confirmed = 284;
const completed = 36;
const tasks = 48;
export const dashboard = {
  days: 45,
  totalGuests,
  confirmed,
  completed,
  tasks,
  pending: totalGuests - confirmed,
  confirmedPercent: Math.round((confirmed / totalGuests) * 100),
  progress: Math.round((completed / tasks) * 100),
};
