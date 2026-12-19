import type { vehicles } from "./schema";

// FirstGear demo fleet. Cars represent dual-control training cars.
export const demoFleet: (typeof vehicles.$inferInsert)[] = [
  { name: "Activa 125", type: "two_wheeler", regNumber: "KA01AB1234" },
  { name: "Maruti Swift", type: "car", capacity: 4, regNumber: "KA01CD5678" },
  { name: "Hyundai i10", type: "car", capacity: 4, regNumber: "KA01EF9012" },
  ...["Maruti Alto", "Hyundai i20", "Tata Tiago", "Maruti Wagon R", "Honda Amaze",
    "Maruti Dzire", "Hyundai Santro", "Tata Tigor", "Maruti Baleno", "Renault Kwid"]
    .map((name, i) => ({ name, type: "car" as const, capacity: 4, regNumber: "MH12DG" + (1001 + i) })),
  ...["TVS Jupiter", "Suzuki Access", "Honda Dio", "Yamaha Fascino", "TVS Ntorq"]
    .map((name, i) => ({ name, type: "two_wheeler" as const, regNumber: "MH12DG" + (2001 + i) })),
];
