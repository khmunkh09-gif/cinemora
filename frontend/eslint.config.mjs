// eslint.config.mjs
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = defineConfig([
  // 1. Next.js-ийн үндсэн болон Core Web Vitals шалгалтын дүрмүүд
  ...nextVitals,

  // 2. ESLint шалгалтаас алгасах хавтас болон файлууд
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
