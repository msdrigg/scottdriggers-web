import ts from "@typescript-eslint/eslint-plugin";
import parser from "@typescript-eslint/parser";
export default [
    {
        files: ["**/*.{ts,tsx,jsx}"],
        languageOptions: { parser },
        plugins: { "@typescript-eslint": ts },
        rules: {
            "@typescript-eslint/no-unused-vars": [
                "error",
                { argsIgnorePattern: "^_" },
            ],
            "@typescript-eslint/no-duplicate-enum-values": "error",
        },
    },
];
