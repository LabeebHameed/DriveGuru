const date = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });
const time = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });

export const formatDate = (d: Date) => date.format(d);
export const formatTime = (d: Date) => time.format(d);
