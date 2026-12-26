// ENGINE 1: data and configuration. Teams, players, ratings and pitch.
// The ratings here are demo values typed by us. "npm run ratings" can replace them with ratings
// counted from Cricsheet matches (see scripts/buildRatings.ts).
export type Player = { name: string; cricsheet: string; batting: number; bowling: number };
export type Team = { name: string; players: Player[] };

const p = (name: string, cricsheet: string, batting: number, bowling: number): Player =>
  ({ name, cricsheet, batting, bowling });

export const TEAMS: Team[] = [
  { name: "India", players: [
    p("Rohit Sharma", "RG Sharma", 85, 40), p("Shubman Gill", "Shubman Gill", 80, 40), p("Virat Kohli", "V Kohli", 90, 40),
    p("Suryakumar Yadav", "SA Yadav", 90, 40), p("Rishabh Pant", "RR Pant", 78, 40), p("Hardik Pandya", "HH Pandya", 78, 70),
    p("Ravindra Jadeja", "RA Jadeja", 68, 76), p("Axar Patel", "AR Patel", 62, 78), p("Kuldeep Yadav", "Kuldeep Yadav", 35, 84),
    p("Jasprit Bumrah", "JJ Bumrah", 30, 93), p("Arshdeep Singh", "Arshdeep Singh", 28, 78) ] },
  { name: "Australia", players: [
    p("Travis Head", "TM Head", 86, 40), p("David Warner", "DA Warner", 82, 40), p("Mitchell Marsh", "MR Marsh", 80, 60),
    p("Glenn Maxwell", "GJ Maxwell", 84, 62), p("Josh Inglis", "JP Inglis", 72, 40), p("Tim David", "TH David", 76, 40),
    p("Marcus Stoinis", "MP Stoinis", 72, 65), p("Pat Cummins", "PJ Cummins", 45, 80), p("Mitchell Starc", "MA Starc", 40, 82),
    p("Adam Zampa", "A Zampa", 28, 82), p("Josh Hazlewood", "JR Hazlewood", 26, 86) ] },
];

export const PITCHES = ["balanced", "batting", "bowling"] as const;
export type Pitch = (typeof PITCHES)[number];
export const AVERAGE_RATING = 70;
