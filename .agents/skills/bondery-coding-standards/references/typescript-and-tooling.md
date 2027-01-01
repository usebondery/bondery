# TypeScript and tooling

## Type safety

- Keep public boundaries explicit: component props, exported functions, API payloads, and shared package exports need stable types.
- Prefer inference for obvious local values; add annotations when they document a contract or prevent widening.
- Use `unknown` for untrusted input and narrow it with Zod, type guards, or control flow.
- Do not use `any` unless the boundary cannot be modeled reasonably; explain the constraint at the use site.
- Avoid non-null and type assertions when validation or a better state model can prove the value.
- Reuse generated Prisma types and shared `@bondery/schemas` contracts instead of recreating lookalike interfaces.

## Biome is authoritative

Root [`biome.json`](../../../../biome.json) enforces:

- Spaces with width 2, LF endings, and a 100-character line width
- Double quotes, semicolons, trailing commas, and parenthesized arrow parameters
- Block statements for control flow
- Organized imports and sorted attributes, enum members, interface members, and object keys. Assist `useSortedKeys` is off under `apps/webapp/src/lib/query/**` so `queryFn` stays before `getNextPageParam` on infinite queries.
- No `console` in application code; narrow script/config overrides are declared in `biome.json`
- No undeclared environment variables; allowed patterns are declared centrally
- A 500-line file limit, with explicit narrow overrides only
- No more than 5 nested callbacks in one function; extract a helper instead of nesting deeper
- Do not reassign a parameter; copy it into a `const` or `let` when a new value is needed
- Collapse `else { if (…) … }` into `else if (…)`
- Named React components are function declarations, never class components except error boundaries that implement `componentDidCatch`
- `function` expressions and `export default function()` must have a name (`useNamedFunction`). Arrow functions and object methods are out of scope. Prefer a named declaration or an arrow, not an anonymous `function()`.
- Prefer destructuring when a local copies a same-named property or a fixed array index (`useDestructuring`). Write `const { foo } = obj` and `const [first] = arr`, not `const foo = obj.foo` or `const first = arr[0]`. Regex groups: `const [block] = match` and `const [, name] = match`.
- Do not compare with `== null` or `!= null` (`noEqualsToNull`). Write `=== null` / `!== null`. If undefined is also in the domain, write `value === null || value === undefined` or `value !== null && value !== undefined`.
- `Array#sort` and `toSorted` take a compare function (`useArraySortCompare`). Strings: `(left, right) => left.localeCompare(right)`. Numbers: `(left, right) => left - right`.
- Put every non-export declaration above the first export (`useExportsLast`). Directives and imports stay at the top. If a later helper is a dependency of an earlier export, declare it first, then `export { … }` at the end. Do not duplicate a declaration to satisfy the rule.
- Hoist a `/.../` inside a function to a module-level `const NAME = /.../` after imports (`useTopLevelRegex`). Skip `g` and `y` flags. Do not hoist a regex that must be new each call. A module-level regex with `g` or `y` is an error when the file calls `.test()` or `.exec()` on it, because it keeps `lastIndex` between calls (`biome/plugins/no-stateful-regex-constant.grit`). It is safe with `matchAll`, `replace`, and `split`.
- Use `new RegExp` only for an interpolated pattern (`useRegexLiterals`). Escape each value in it: `RegExp.escape(value)` in scripts, `escapeRegExp(value)` from `@bondery/helpers/text` in app and package code. An UPPER_CASE constant and `OTHER_RE.source` are patterns and need no escape (`biome/plugins/no-unescaped-regexp-interpolation.grit`).
- Keep import statements first after directives and file comments (`useImportsFirst`).
- Do not use the `void` operator (`noVoid`). For a promise the caller cannot await, call `detachPromise` from `@bondery/helpers/async`. Pass `onRejected` when the caller has a logger. A `.mjs` or plain `.js` file that cannot import helpers uses `.then(() => undefined, onRejected)`.
- `Number#toFixed()` always takes a digit count (`useNumberToFixedDigitsArgument`). Write `.toFixed(0)`, not `.toFixed()`.
- CSS must be Baseline newly available (`useBaseline`, `available: "newly"`). Gate other properties with `@supports`. `::selection` is allowlisted because Biome 2.6.8 still reports it.
- Group digits in long numbers (`useNumericSeparators`). Prefer object spread over `Object.assign` (`useObjectSpread`). Scripts that are not ESM modules keep `"use strict"` (`useStrictMode`). JSDoc block lines use one asterisk (`useSingleJsDocAsterisk`).
- Write array types as `T[]` and `readonly T[]`, not `Array<T>` or `ReadonlyArray<T>` (`useConsistentArrayType`, `syntax: "shorthand"`). Wrap unions and function types: `(string | number)[]`.
- Arrow functions that only `return` a value omit the braces (`useConsistentArrowReturn`, `style: "asNeeded"`). Keep a block when the body has a directive, a comment, or a bare `return`.
- Do not write `public` on class members (`useConsistentMemberAccessibility`, `accessibility: "noPublic"`). Default accessibility is public. Keep `private` and `protected`.
- Interface and type-alias call members use property syntax (`useConsistentMethodSignatures`, `style: "property"`): `fn: (arg: T) => R`, not `fn(arg: T): R`. Property form is contravariant under `strictFunctionTypes`. One exception: `packages/translations/src/i18n-types.ts` keeps a method-form `bivarianceHack` so `t as LooseTranslateFn` still overlaps i18next overloads. That file turns the rule off in `biome.json`.
- `var` is an error (`noVar`). `useVarsOnTop` stays on so a `var` that slips through must still sit at the top of its scope.
- `for-in` is an error (`noForIn`). Prefer `for...of` or `Object.keys` / `Object.entries`. `useGuardForIn` stays on so a `for-in` that exists must still wrap the body in `if (Object.hasOwn(obj, key))`.
- Do not call `process.exit()`; set `process.exitCode` and return, or throw
- Do not use TypeScript `enum`, `namespace`, or constructor parameter properties (`erasableSyntaxOnly` already forbids them)
- Object literals use shorthand (`{ foo }` not `{ foo: foo }`)
- One class per file; split implementations when a file grows a second class
- Prefer ESM; Expo `metro.config.js` and `babel.config.js` stay CommonJS because Metro loads them that way
- Biome domains `next`, `react`, `tailwind`, `test`, `tanstackQuery`, `project`, and `types` are `"all"` (nursery included). `noPrivateImports`, `noUntrustedLicenses`, `useArraySortCompare`, and `useConsistentEnumValueType` are on. Also on: `noUndeclaredVariables`, `noUselessCall`, `noUselessSplice`, `noVar`, `useVarsOnTop`, `noForIn`, `useGuardForIn`, `noEqualsToNull`, `noAlert`, `noBitwiseOperators`, `useNamedFunction`, `useConsistentArrayType`, `useConsistentArrowReturn`, `useConsistentMemberAccessibility`, `useConsistentMethodSignatures`. Drizzle stays off (Prisma is the data layer). The `types` domain turns on Biome’s type inference. `useDisposables`, `useRegexpExec`, and `useStrictBooleanExpressions` stay off.
- These are `error`, above the recommended `warn` or `info` default: `noExplicitAny`, `noNonNullAssertion`, `noTsIgnore`, `noBannedTypes`, `useParseIntRadix`, `noJsonUnsafeValues`, `noExtraNonNullAssertion`, `noConfusingVoidType`, `noSubtractionComparison`, `noArraySortForMinMax`, `noConfusingArraySplice`, `noDocumentCookie`, `noUnusedImports`, `noInvalidFileInputAccept`, `noExtendNative`, `noDuplicateDependencies`, `noDuplicateSelectors`. `check:changed` fails on errors, so these stop an agent before CI.
  - `javascript.globals` lists `__DEV__` for Expo. Do not add `chrome` there; the extension uses `browser` from `wxt/browser`.
  - `noUnsafeTypeAssertion` stays **off**. It bans every `as T` except `as const`. This tree has over a thousand of those at Prisma rows, OpenAPI YAML, and DOM scrape. The casts that hide outside data have their own plugin: see `no-unchecked-boundary-cast.grit` below. `noUselessTypeAssertion` already rejects assertions that do no work.
- React domain rules that stay **on**: `noDuplicatedSpreadProps`, `noJsxLeakedDollar`, `noLeakedRender`, `noUnknownAttribute`, `useReactCompiler`, `useUniqueElementIds`.
- Rules that stay **off** (do not enable them later without a new decision):
  - `noJsxPropsBind` flags inline arrow functions, function expressions, and `.bind()` in JSX props. That is a legacy re-render concern. It produces noise in modern React, and more so with the React Compiler.
  - `useReactNamingConvention` only enforces names for `createContext`, `useId`, and `useRef` results. That is cosmetic. It costs churn and does not catch bugs.
  - `useComponentExportOnlyModules` forbids helper and constant co-exports from a component file. That is a file-layout preference. It costs churn and does not catch bugs.
  - `noUnresolvedImports`: `tsc` already fails on unresolved imports, and it understands exports maps, paths, and custom conditions. Biome's resolver is a second implementation that tends to disagree in monorepos, and it adds a project scan to every lint run.
  - `useImportExtensions` forces `.js` or `.ts` extensions on relative imports. That only makes sense for packages resolved with NodeNext, and there `tsc` already enforces it. For everything on the bundler preset it would add noise and fight framework tooling. Leave it off globally. Enable it only in a Node preset override if you want a lint-time autofix for those packages.
  - `useStrictBooleanExpressions` is the Biome counterpart of typescript-eslint's `strict-boolean-expressions`. It outlaws truthiness checks on strings, numbers, and nullable values, which produces a flood of churn. `noUncheckedIndexedAccess`, `noLeakedRender`, and the floating-promise rules already cover its main bug classes.
  - `useRegexpExec` is a stylistic preference for `exec` over `match`, with negligible bug-catching value.
  - `useDisposables` flags disposable objects assigned to variables without `using` or `await using`. That only helps once the code actually uses explicit resource management, and the mobile and extension runtimes would need to support it. Leave it off until `using` is adopted deliberately.
  - `useLiteralKeys` wants `obj.key` for a string literal key. TypeScript `noPropertyAccessFromIndexSignature` (TS4111) requires `obj["key"]` when the name comes from an index signature, such as `RegExpExecArray.groups`. Keep the TypeScript rule. Leave this Biome rule off.
  - `noSecrets` flags high-entropy strings. It matches identifiers, phone numbers, and prose. Leave it off.
  - `noMisplacedAssertion` requires `assert` and `expect` to be written directly inside `it()`. Test helpers that an `it()` calls are flagged. Leave it off.
  - `noSyncMethods` flags `readFileSync` and the other blocking calls. Scripts, tests, and the mobile sync code use them. Leave it off.
- `noUnknownAttribute` is off under `apps/website/src/components/landing/features/lock3d/**`. Those files use React Three Fiber host elements (`mesh`, `group`, `directionalLight`), whose props are Three.js fields, not DOM attributes.
- `noBitwiseOperators` is off in the files that encode bits on purpose: Unix modes, x509 key usage, Chrome Web Store key id, djb2/RGB hashes, and vCard base64. `noAccidentalBitwiseOperators` still runs on those files.
- Next.js apps load images with `next/image` and scripts with `next/script`
- Put Tailwind utilities on native hosts (`div`, React Native `View`/`Text`/`Pressable`, React Email `Section`/`Text`), or inside the component that owns the look
- Callers change a design-system component through props, not extra utility classes
- Named `@theme` tokens replace arbitrary Tailwind values (`w-[320px]`) and raw palette classes (`text-gray-700`)
- Node tests use `it()`; Playwright specs use `test()`; titles start in lowercase; `expect()` stays outside `if` / `?:` / `&&`
- CSS colors use `rgb()` / `hsl()` / `oklch()` / named colors, not hex
- Do not spread inside `map()` / `flatMap()` callbacks (`noMapSpread`). `Object.assign` is also an error (`useObjectSpread`). Build a new array with `for...of` and `push({ ...item, extra })`, or `item.concat(...)` for arrays, so originals stay unchanged
- Await the value first, then update shared state (`const delta = await get(); total += delta`)
- Empty blocks must contain a comment that states why they are empty, or be replaced with real handling
- `className` joins go through `cn()` from the `cn` package. Biome plugin
  [`use-cn-for-classname.grit`](../../../../biome/plugins/use-cn-for-classname.grit) rejects a
  template literal, a `+`, a `.join()`, `clsx`, `cx`, `classnames`, and `joinClassNames` in
  `className`. `cn()` also resolves Tailwind conflicts, so a caller's class overrides the
  component's default instead of depending on CSS order.
- A webapp or mantine-next calendar day uses `formatLocalCalendarDate()` from
  `@bondery/helpers/date`. Biome plugin
  [`use-local-calendar-date.grit`](../../../../biome/plugins/use-local-calendar-date.grit)
  rejects `toISOString().slice(0, 10)` and `valueFormat={dateInputValueFormat()}`.
- Data from outside the program gets its type from a check, not from a cast. Outside data is a
  response, stored JSON, a cookie, a queue or socket message. Use `readJson`, `parseJson` or
  `parseBoundary` from `@bondery/helpers/boundary` with a Zod schema. The error names the path of
  each fault and never the value. Biome plugin
  [`no-unchecked-boundary-cast.grit`](../../../../biome/plugins/no-unchecked-boundary-cast.grit)
  rejects a `JSON.parse()` that is not `unknown`, a cast of `.json()`, and `as unknown as T` in
  `apps/*/src` and `packages/*/src`. Tests are exempt. For a cast that is correct, such as a wrong
  type in a library, add `// biome-ignore lint/plugin: <reason>`.
- In a client, a schema lists only the fields that the client reads. The installed app or extension
  can be older or newer than the API, so a strict schema would refuse a good response.
- A Prisma JSON column is written with `toPrismaJson()` from `apps/api/src/lib/data/prisma-json.ts`.

When a code-structure rule has no native Biome rule, add a GritQL plugin in `biome/plugins/`. Prefer GritQL where one file decides the rule. Do not add a `scripts/check` script for a pattern GritQL can match. See [`adding-a-check.md`](../../bondery-verification-loop/references/adding-a-check.md).

Do not restate formatter choices in reviews or hand-format around them. Change `biome.json` only when the repository-wide policy itself is intentionally changing.

## Isolated declarations

Every app and package `tsconfig.json` extends a preset from `@bondery/typescript-config`: `base.json`, `nextjs.json`, or `react-library.json`. `nextjs.json` extends `base.json`.

Mobile and the Chrome extension use an `extends` array. The vendor config is first (`expo/tsconfig.base` or `./.wxt/tsconfig.json`). `@bondery/typescript-config/base.json` is last so overlapping keys use our flags.

`tsBuildInfoFile` lives only in `base.json` as `${configDir}/tsconfig.tsbuildinfo`. App and package tsconfigs do not set that path. The incremental file stays next to `tsconfig.json`, where `*.tsbuildinfo` is already ignored.

`base.json` targets `ES2022` and sets `allowJs` to false. App tsconfigs and `nextjs.json` do not turn `allowJs` on. Expo's preset sets `allowJs` true; mobile lists our base last so the flag stays false. TypeScript programs include `.ts` and `.tsx` only. Node scripts stay `.mjs` and are not part of `tsc`. `check:tsconfig-extends` fails a tsconfig that sets `allowJs` to true.

`base.json` sets `moduleDetection` to `force`. Every non-declaration file is a module. A `.ts` file with no import or export is still a module. A `.d.ts` file with no import or export stays a script, so a global augmentation keeps working.

`base.json` enables `noUnusedLocals` and `noUnusedParameters`. App tsconfigs do not set a lower `target`. Unused locals are removed. Unused parameters may use a `_` prefix.

`base.json` enables `noPropertyAccessFromIndexSignature`. Dot access is only for known named keys. `NodeJS.ProcessEnv` and `Record<string, T>` are index signatures, so read them with `env["NAME"]`. When the key set is closed, give it a named type or `Record<Union, T>` instead of `Record<string, T>`. Do not add extra named keys to `ProcessEnv`.

Compiled workspace packages that emit `.d.ts` files enable `isolatedDeclarations` in `@bondery/typescript-config/base.json`. Every exported function, const, and class member needs an explicit type so declaration emit does not walk other files.

`@bondery/schemas` turns the flag off. Zod schemas are composed with `.extend()`, `.pick()`, and `.shape`. Annotating those exports as `z.ZodType<T>` would satisfy the compiler and break composition.

Apps that do not emit declarations (`noEmit`, or `declaration: false`) keep the flag off.

## Imports and environment access

- Import public package subpaths, not another workspace's `src/` internals.
- Follow the compiled-package and `.js` internal-import rules in [`bondery-core`](../../bondery-core/SKILL.md).
- Do not add barrel files merely for shorter imports; use existing package exports.
- Read environment values through established config/env helpers. New variables must be added to the canonical environment manifest and examples, not only to `process.env` access. `process.env.NAME` is a TS4111 error; use `process.env["NAME"]` or a typed config helper.
- Keep secrets server-side and never expose them through public-prefixed variables or client bundles.

## Verification

Use `pnpm run check:changed` first. It runs `biome check --write` on the changed files only
(errors fail; warnings do not). Do not run `biome check --write .`.

For full CI parity:

```bash
pnpm exec biome ci .
```

CI `pnpm exec biome ci .` fails on warnings too. `noExcessiveLinesPerFunction` is warn. Do not split large functions unless a task asks for it.

Do not use root `pnpm run lint` for verification; it runs `biome check --write .` and mutates files the diff did not touch. Route type checks, package consumers, tests, and boundary checks through [`bondery-verification-loop`](../../bondery-verification-loop/SKILL.md).

## Tooling checklist

- [ ] Untrusted values are validated or narrowed from `unknown`
- [ ] Shared/generated types are reused instead of duplicated
- [ ] Assertions and `any` are absent or justified at the boundary
- [ ] Imports respect package exports and compiled-package rules
- [ ] Environment variables use canonical helpers/manifests and do not expose secrets
- [ ] `pnpm run check:changed` passed (Biome `--write` on changed files)
- [ ] Workspace type checks and consumer checks follow `bondery-verification-loop`
