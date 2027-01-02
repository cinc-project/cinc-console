// eslint-config-next, in a package of its own so that typescript-eslint gets
// TypeScript 6. It can't load 7, which the rest of the project uses.
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [...nextVitals, ...nextTs];

export default config;
