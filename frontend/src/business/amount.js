// Display only. Keep paise and leave payment payloads and calculations untouched.
const inr = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR"});
export const money = value => inr.format(value || 0).replace(/\.00$/, "");
export const plainAmount = value => Number(value).toFixed(2).replace(/\.00$/, "");
