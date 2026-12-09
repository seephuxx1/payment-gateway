import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = readFileSync(new URL("../../src/shared/utils/clipboard.ts", import.meta.url), "utf8");
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function browser({ secure = false, modern, fallback = true, throws = false } = {}) {
  const calls = { modern: [], fallback: [], prompts: [], removed: 0, focused: 0, restored: 0 };
  class Element {
    focus() {
      calls.focused++;
    }
  }
  const textarea = {
    style: {},
    select() {},
    setSelectionRange() {},
    remove() {
      calls.removed++;
    },
  };
  const context = vm.createContext({
    exports: {},
    // The manual-copy fallback opens an in-app dialog; record what it was asked to show.
    require: () => ({ promptDialog: (options) => void calls.prompts.push(options.initialValue) }),
    HTMLElement: Element,
    navigator: modern
      ? {
          clipboard: {
            writeText: async (value) => {
              calls.modern.push(value);
              if (modern === "reject") throw Error("Permission denied");
            },
          },
        }
      : {},
    window: {
      isSecureContext: secure,
      getSelection: () => ({
        rangeCount: 1,
        getRangeAt: () => ({ cloneRange: () => ({}) }),
        removeAllRanges() {},
        addRange() {
          calls.restored++;
        },
      }),
    },
    document: {
      activeElement: new Element(),
      createElement: () => textarea,
      body: { appendChild() {} },
      execCommand: (command) => {
        assert.equal(command, "copy");
        calls.fallback.push(textarea.value);
        if (throws) throw Error("Copy blocked");
        return fallback;
      },
    },
  });
  vm.runInContext(code, context);
  return { copy: context.exports.copyText, calls };
}

test("HTTPS uses Clipboard API without a temporary element", async () => {
  const { copy, calls } = browser({ secure: true, modern: "success" });
  assert.equal(await copy("example"), true);
  assert.deepEqual(calls.modern, ["example"]);
  assert.deepEqual(calls.fallback, []);
  assert.equal(calls.removed, 0);
});

test("HTTP with no Clipboard API copies via fallback and restores focus/selection", async () => {
  const { copy, calls } = browser();
  assert.equal(await copy("ทดสอบ\n123"), true);
  assert.deepEqual(calls.fallback, ["ทดสอบ\n123"]);
  assert.equal(calls.removed, 1);
  assert.equal(calls.focused, 1);
  assert.equal(calls.restored, 1);
});

test("Clipboard permission denial falls back without an unhandled rejection", async () => {
  const { copy, calls } = browser({ secure: true, modern: "reject" });
  assert.equal(await copy("example"), true);
  assert.deepEqual(calls.fallback, ["example"]);
});

for (const throws of [false, true]) {
  test(`blocked fallback (throws=${throws}) offers manual copy without claiming success`, async () => {
    const { copy, calls } = browser({ fallback: false, throws });
    assert.equal(await copy("example"), false);
    assert.deepEqual(calls.prompts, ["example"]);
    assert.equal(calls.removed, 1);
    assert.equal(calls.focused, 1);
  });
}

test("server environment safely returns false", async () => {
  const context = vm.createContext({ exports: {}, require: () => ({ promptDialog: () => undefined }) });
  vm.runInContext(code, context);
  assert.equal(await context.exports.copyText("example"), false);
});
