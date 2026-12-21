// const ORDER = ["chiccasual", "eveningedit", "prettyinpastel", "jumpsuit", "merrynye"];

// const rank = (name = "") => {
//   const key = name.toLowerCase()
//     .replace(/&|\band\b/g, "")
//     .replace(/[^a-z]/g, "")
//     .replace(/^the/, "")
//     .replace(/s$/, "");
//   const i = ORDER.indexOf(key);
//   return i === -1 ? ORDER.length : i;
// };

// export const sortByCategory = (list = []) =>
//   [...list].sort((a, b) => rank(a.category) - rank(b.category));


const ORDER = [
  "chiccasual",
  "eveningedit",
  "prettyinpastels",
  "jumpsuit",
  "merrynye",
];

const normalizeCategory = (name = "") => {
  return name
    .toLowerCase()
    .trim()
    .replace(/&/g, "and")
    .replace(/\band\b/g, "")
    .replace(/^the\s*/g, "")
    .replace(/[^a-z]/g, "")
    .replace(/s$/, "");
};

const rank = (name = "") => {
  const index = ORDER.indexOf(normalizeCategory(name));
  return index === -1 ? ORDER.length : index;
};

export const sortByCategory = (list = []) => {
  return [...list].sort((a, b) => {
    const rankA = rank(a.category);
    const rankB = rank(b.category);

    return rankA - rankB ||
      (a.category || "").localeCompare(b.category || "");
  });
};
