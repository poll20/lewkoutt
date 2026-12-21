const ORDER = ["chiccasual", "eveningedit", "prettyinpastel", "jumpsuit", "merrynye"];

const rank = (name = "") => {
  const key = name.toLowerCase()
    .replace(/&|\band\b/g, "")
    .replace(/[^a-z]/g, "")
    .replace(/^the/, "")
    .replace(/s$/, "");
  const i = ORDER.indexOf(key);
  return i === -1 ? ORDER.length : i;
};

export const sortByCategory = (list = []) =>
  [...list].sort((a, b) => rank(a.category) - rank(b.category));