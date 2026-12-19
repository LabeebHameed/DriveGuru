export const CATEGORIES = ["course_fee", "extra_lesson", "licence_service", "refresher", "govt_fee"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  course_fee: "Course fee",
  extra_lesson: "Extra lessons",
  licence_service: "Licence services",
  refresher: "Refresher",
  govt_fee: "Government (RTO) fees",
};

export const METHODS = ["cash", "card", "upi"] as const;
export type Method = (typeof METHODS)[number];
export const METHOD_LABEL: Record<Method, string> = { cash: "Cash", card: "Card", upi: "UPI" };

export const SCHOOL = {
  name: "FirstGear Driving School",
  city: "Kodungallur, Kerala",
  gstin: "32XXXXX0000X1ZX (placeholder)",
};
