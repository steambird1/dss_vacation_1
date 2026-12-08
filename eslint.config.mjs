// @ts-check
/**
 * Static TypeScript (STS) 子集 —— ESLint 扁平配置（flat config，适用于 ESLint 9+）
 *
 * 依据 restrictions.md 编写。
 *
 * 依赖全部**全局安装**（本目录不装 node_modules）：
 *   npm install -g eslint @eslint/js typescript-eslint typescript@^6
 * 运行：直接执行全局的 `eslint`（Windows 下为 %APPDATA%\npm\eslint.cmd）。
 * 下面的 loadPkg() 先从全局 npm 目录解析 @eslint/js / typescript-eslint，
 * 找不到时才回退到本目录的 node_modules（兼容有人在本地 npm install 的情况）。
 */

import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** 全局 npm 的 node_modules 可能所在的目录（按命中概率排序） */
function globalNodeModulesDirs() {
  /** @type {string[]} */
  const dirs = [];
  const add = (/** @type {string | undefined} */ d) => {
    if (d && !dirs.includes(d)) dirs.push(d);
  };
  // 1) 正在运行的全局 eslint 本体：.../npm/node_modules/eslint/bin/eslint.js
  const bin = (process.argv[1] || "").replace(/\\/g, "/");
  const m = bin.match(/^(.*)\/node_modules\/eslint\/bin\/eslint(?:\.c?js)?$/);
  if (m) add(m[1]);
  // 2) npm 配置的 prefix（等价于 `npm root -g` 的输出）
  if (process.env.npm_config_prefix) {
    add(path.join(process.env.npm_config_prefix, "node_modules"));
    add(path.join(process.env.npm_config_prefix, "lib", "node_modules"));
  }
  // 3) 各平台默认的全局位置
  if (process.platform === "win32" && process.env.APPDATA) {
    add(path.join(process.env.APPDATA, "npm", "node_modules"));
  }
  add(path.join(os.homedir(), ".npm-global", "lib", "node_modules"));
  add("/usr/local/lib/node_modules");
  add("/usr/lib/node_modules");
  return dirs.filter(existsSync);
}

/** @type {((id: string) => unknown) | null} */
let globalRequire = null;
for (const dir of globalNodeModulesDirs()) {
  try {
    const req = createRequire(path.join(dir, "_eslint_config_resolver.js"));
    req.resolve("typescript-eslint"); // 该目录确实有 lint 包才算数
    globalRequire = req;
    break;
  } catch {
    /* 换下一个候选目录 */
  }
}

/** 全局优先，找不到再回退到本地 node_modules */
function loadPkg(/** @type {string} */ id) {
  if (globalRequire) {
    try {
      return globalRequire(id);
    } catch {
      /* 回退 */
    }
  }
  return createRequire(import.meta.url)(id);
}

const js = loadPkg("@eslint/js");
const tseslint = loadPkg("typescript-eslint");

/* ------------------------------------------------------------------ *
 * 小工具：遍历 AST（跳过 parent 指针，避免死循环）
 * ------------------------------------------------------------------ */
/**
 * @param {any} node
 * @param {(n: any) => void} visit
 */
function walk(node, visit) {
  if (!node || typeof node.type !== "string") return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) walk(child, visit);
    } else if (value && typeof value.type === "string") {
      walk(value, visit);
    }
  }
}

/** 判断某个导出语句是否位于 namespace 内部 */
function insideNamespace(node) {
  let cur = node;
  while (cur.parent) {
    cur = cur.parent;
    if (cur.type === "TSModuleDeclaration" || cur.type === "TSModuleBlock") return true;
    if (cur.type === "Program") return false;
  }
  return false;
}

/** STS 中不允许 new 的“包装类型”（它们是命名空间/接口，不是类）。
 *  其余在运行时完全不存在的标准库（Date、Map……）由 sts/no-unsupported-builtin 负责。 */
const NON_CLASS_BUILTINS = ["Array", "Object", "Function", "Number", "String", "Boolean"];

/* ------------------------------------------------------------------ *
 * 参数个数规则的共用辅助函数
 * ------------------------------------------------------------------ */

/** 统计形参个数：跳过 TypeScript 的 `this` 参数（pxt 给类方法隐式加上 this，不算用户参数） */
function countParams(fn) {
  let n = 0;
  for (const p of (fn && fn.params) || []) {
    const t = p.typeAnnotation && p.typeAnnotation.typeAnnotation;
    if (t && t.type === "TSThisType") continue;
    n++;
  }
  return n;
}

/** 取函数的名字：声明名 > 所在类方法/对象方法的键名 > (匿名函数) */
function fnName(fn) {
  if (fn.id && fn.id.name) return fn.id.name;
  const p = fn.parent;
  if (p && p.type === "MethodDefinition" && p.key && p.key.type === "Identifier" && !p.computed) {
    return p.key.name;
  }
  if (p && p.type === "Property" && p.key && p.key.type === "Identifier" && !p.computed) {
    return p.key.name;
  }
  return "(匿名函数)";
}

/**
 * 标识符是否处在“值位置”——即把函数当值用（赋值、传参、返回、存进对象/数组等）。
 * 直接调用 f(...)、声明处、属性名、形参名、类型引用等都不算。
 */
function isValuePosition(node) {
  const p = node.parent;
  if (!p) return false;
  if (p.id === node) return false; // 各种声明处的标识符（const f = ... 的 f）
  if (p.key === node && !p.computed) return false; // 属性名 / 方法名
  if (p.property === node && !p.computed) return false; // obj.f 的 f
  if (p.local === node || p.exported === node || p.imported === node) return false;
  if (p.label === node) return false;
  if (Array.isArray(p.params) && p.params.includes(node)) return false; // 形参
  if (p.type === "TSTypeReference" && p.typeName === node) return false; // 类型引用
  if (p.type === "LabeledStatement" && p.label === node) return false;
  if (p.type === "AssignmentExpression" && p.left === node) return false; // 给它赋值不算取它的值
  if ((p.type === "CallExpression" || p.type === "NewExpression") && p.callee === node) return false;
  // —— 以下都是“类型/继承上下文”，不是把值当值用 ——
  if (p.type === "ClassDeclaration" && p.superClass === node) return false; // class B extends A
  if (p.type === "TSExpressionWithTypeArguments") return false; // extends / implements 子句
  if (p.type === "TSQualifiedName") return false; // ns.Type 的 ns
  if (p.type === "TSTypeQuery") return false; // typeof X（类型位置）
  if (p.type === "TSTypeParameter") return false; // <T> 的 T
  if (p.type === "TSTypeParameterDeclaration" || p.type === "TSTypeParameterInstantiation") return false;
  return true; // 直接调用 f(...) 之外的引用都视为“当值用”
}

/**
 * “值上下文”白名单——比 isValuePosition 更严格，只认明确把表达式当值传递的写法。
 * 用于「方法当值」「类当值」这类判定：宁可漏报，也不要因为处在类型/继承上下文而误报。
 * opts.memberObject 为 false 时，`A.x` 中的 A 不算（A 只是静态成员的接收者）。
 */
function isValueUse(node, opts) {
  const allowMemberObject = !opts || opts.memberObject !== false;
  const p = node.parent;
  if (!p) return false;
  switch (p.type) {
    case "VariableDeclarator": return p.init === node;          // const f = g
    case "AssignmentExpression": return p.right === node;        // f = g
    case "AssignmentPattern": return p.right === node;
    case "Property": return p.value === node && !p.method;       // { cb: f }
    case "PropertyDefinition": return p.value === node;          // class C { f = g }
    case "ArrayExpression": return true;                         // [f]
    case "CallExpression":
    case "NewExpression":
      return (p.arguments || []).includes(node);                 // h(f) / new C(f)
    case "ReturnStatement": return true;                         // return f
    case "ConditionalExpression": return true;                   // c ? f : g
    case "LogicalExpression":
    case "BinaryExpression":
    case "SequenceExpression":
    case "UnaryExpression":
    case "SpreadElement":
      return true;
    case "ExpressionStatement": return p.expression === node;     // g.f;（裸表达式）
    case "MemberExpression": return allowMemberObject && p.object === node; // g.f 里的 g
    case "TaggedTemplateExpression": return p.tag === node;
    default: return false;
  }
}

/** 沿作用域链查找名字对应的变量（找不到返回 null） */
function findVariable(sourceCode, node, name) {
  try {
    for (let s = sourceCode.getScope(node); s; s = s.upper) {
      if (s.set && typeof s.set.get === "function") {
        const v = s.set.get(name);
        if (v) return v;
      }
    }
  } catch (e) {
    /* 取不到作用域时按“查不到”处理 */
  }
  return null;
}

/**
 * 函数表达式 / 箭头函数本身是否被当作值使用。
 * 只有三类不算：立即调用的 IIFE、类方法定义、对象字面量方法 { m() {} }。
 * （存进变量、当实参、当属性值……都会被装箱成函数值。）
 */
function isFnExprUsedAsValue(fn) {
  const p = fn.parent;
  if (!p) return false;
  if ((p.type === "CallExpression" || p.type === "NewExpression") && p.callee === fn) return false;
  if (p.type === "MethodDefinition") return false; // 类方法定义
  if (p.type === "Property" && p.method) return false; // 对象字面量方法 { m() {} }
  return true;
}

/* ------------------------------------------------------------------ *
 * 内联插件：sts —— 用核心 ESLint 规则无法表达的 STS 限制
 * ------------------------------------------------------------------ */
const stsPlugin = {
  rules: {
    /* ---- 类型系统 ------------------------------------------------ */

    // 联合类型 (A | B) 与交叉类型 (A & B)
    // restrictions.md「曾经认为是限制，但实测已解除」：pxt 13.2.1/13.2.5 实测编译通过，
    // 但官方 STS 草案仍未将其列入支持项 → 按文档默认级别实现为 warn。
    "no-union-intersection-types": {
      meta: {
        type: "suggestion",
        docs: { description: "联合/交叉类型：实测已支持，按 restrictions.md 给出警告" },
        schema: [],
        messages: {
          union: "联合类型（A | B）：pxt 13.x 实测编译通过，但官方 STS 文档未列为支持特性 → 警告",
          intersection: "交叉类型（A & B）：pxt 13.x 实测编译通过，但官方 STS 文档未列为支持特性 → 警告",
        },
      },
      create(context) {
        return {
          TSUnionType: (node) => context.report({ node, messageId: "union" }),
          TSIntersectionType: (node) => context.report({ node, messageId: "intersection" }),
        };
      },
    },

    // typeof：实测已支持（pxt 13.2.1/13.2.5 编译通过，亦见 pxt #4782「typeof expression」），
    // 但官方 STS 草案把它排除在外 → warn。
    "no-typeof": {
      meta: {
        type: "suggestion",
        docs: { description: "typeof：实测已支持，按 restrictions.md 给出警告" },
        schema: [],
        messages: {
          forbidden: "typeof：pxt 13.x 实测编译通过，但官方 STS 文档未列为支持特性 → 警告",
        },
      },
      create(context) {
        return {
          UnaryExpression(node) {
            if (node.operator === "typeof") context.report({ node, messageId: "forbidden" });
          },
          TSTypeQuery(node) {
            context.report({ node, messageId: "forbidden" });
          },
        };
      },
    },

    // void —— 编译器实测**不支持**（pxt-core 13.2.1 / 13.2.5 均复现），故为 error：
    //  * void 表达式（语句 `void f()`、初始化 `let a = void 0`、箭头函数体 `() => void f()`）
    //      → TS9202（emitter.ts:5231 switch 无 VoidExpression 分支 → unhandled()，
    //        同一 switch 里的 case 在注释块里，emitter.ts:3371 的 emitVoidExpression 是空壳死代码）
    //      或 TS7005/7011（TypeScript 自身的 implicit any 类诊断先报错）
    //  * void 类型的变量（`let x: void`、`let x = f()` 其中 f 返回 void）
    //      → TS9203「void-typed variables not supported」（emitter.ts:1428 typeCheckVar）
    //  * void 类型的形参（`function f(a: void)`）→ TS9200
    //  * 实测**允许**的位置：返回类型 `: void`、函数类型返回 `() => void`、类字段 `x: void`
    "no-void-expression": {
      meta: {
        type: "problem",
        docs: { description: "禁止 void 表达式以及 void 类型的变量/形参（pxt 编译器不支持）" },
        schema: [],
        messages: {
          expr:
            "STS 不支持 void 表达式（pxt 13.2.1 实测 TS9202：VoidExpression not supported）" +
            "；请直接调用函数，或用 undefined 代替 void 0",
          variable:
            "STS 不支持 void 类型的变量（pxt 实测 TS9203：void-typed variables not supported）" +
            "；无返回值的函数请把返回类型写成 : void",
          param: "STS 不支持 void 类型的形参（pxt 实测 TS9200）",
        },
      },
      create(context) {
        const isVoidType = (n) => !!n && n.type === "TSVoidKeyword";
        const checkParams = (node) => {
          for (const p of node.params || []) {
            const ta = p.typeAnnotation && p.typeAnnotation.typeAnnotation;
            if (isVoidType(ta)) context.report({ node: p, messageId: "param" });
          }
        };
        return {
          UnaryExpression(node) {
            if (node.operator === "void") context.report({ node, messageId: "expr" });
          },
          VariableDeclarator(node) {
            const ta = node.id && node.id.typeAnnotation && node.id.typeAnnotation.typeAnnotation;
            if (isVoidType(ta)) context.report({ node: node.id, messageId: "variable" });
          },
          // 形参 void：函数声明 / 函数表达式 / 箭头函数 / 重载签名（方法即 FunctionExpression）
          FunctionDeclaration: checkParams,
          FunctionExpression: checkParams,
          ArrowFunctionExpression: checkParams,
          TSDeclareFunction: checkParams,
        };
      },
    },

    // 对象字面量属性直接用 undefined / null 初始化：
    // pxt 编译器关闭了 strictNullChecks，undefined / null 会被推断为 any，
    // 用 pxt 自带的 ext-typescript 分支实测报 TS7018
    // 「Object literal's property 'b' implicitly has an 'any' type」。
    // 有 contextual type 的位置（带类型标注的变量/字段、有返回类型标注的 return 等）不会报，
    // 因此本规则只检查“无法从语法上确定 contextual type”的对象字面量；调用实参、
    // 数组元素、赋值右值等位置保持放行，避免误报（TypeScript 在这些位置也不会报 TS7018）。
    "no-implicit-any-object-property": {
      meta: {
        type: "problem",
        docs: {
          description:
            "禁止对象字面量属性直接用 undefined / null 初始化（pxt 报 TS7018 隐式 any）",
        },
        schema: [],
        messages: {
          implicitAny:
            "对象字面量属性 '{{name}}' 的值为 {{value}}：pxt 13.x 实测报 TS7018" +
            "（Object literal's property '{{name}}' implicitly has an 'any' type），" +
            "STS 不允许 any；请省略该属性，或给外层对象/变量标注明确的属性类型",
        },
      },
      create(context) {
        const sourceCode = context.sourceCode || context.getSourceCode();
        const isUndefined = (n) => n && n.type === "Identifier" && n.name === "undefined";
        const isNull = (n) => n && n.type === "Literal" && n.value === null;

        function valueKind(n) {
          if (isUndefined(n)) return "undefined";
          if (isNull(n)) return "null";
          return null;
        }

        /** 对象字面量是否处在能提供 contextual type 的位置（有类型标注的变量/字段/返回值等） */
        function hasContextualType(objectExpr) {
          /** @type {any} */
          let node = objectExpr;
          while (node && node.parent) {
            const p = node.parent;
            // const obj: SomeType = { ... }
            if (p.type === "VariableDeclarator" && p.init === node) {
              return !!(p.id && p.id.typeAnnotation);
            }
            // class C { field: SomeType = { ... } }
            if (p.type === "PropertyDefinition" && p.value === node) {
              return !!p.typeAnnotation;
            }
            // return { ... }：函数有返回类型标注时才有 contextual type
            if (p.type === "ReturnStatement") {
              /** @type {any} */
              let fn = p.parent;
              while (
                fn &&
                fn.type !== "FunctionDeclaration" &&
                fn.type !== "FunctionExpression" &&
                fn.type !== "ArrowFunctionExpression"
              ) {
                fn = fn.parent;
              }
              if (!fn) return true;
              // 箭头函数体 `() => ({ ... })` 的期望返回类型无法从语法上判断 → 保守放行
              if (fn.type === "ArrowFunctionExpression" && fn.body === p) return true;
              return !!fn.returnType;
            }
            // 嵌套对象：{ outer: { b: undefined } } → 继续向外看外层对象
            if (
              p.type === "Property" &&
              p.value === node &&
              p.parent &&
              p.parent.type === "ObjectExpression"
            ) {
              node = p.parent;
              continue;
            }
            // 其余位置（实参、数组元素、赋值右值、箭头函数体……）无法从语法上确定，
            // 可能已有 contextual type，为避免误报一律放行。
            return true;
          }
          return false;
        }

        return {
          Property(node) {
            if (!node.parent || node.parent.type !== "ObjectExpression") return; // 排除对象解构
            const kind = valueKind(node.value);
            if (!kind) return;
            // 用户自己声明了同名 undefined（遮蔽全局）时不按内建 undefined 处理
            if (isUndefined(node.value)) {
              const v = findVariable(sourceCode, node.value, "undefined");
              if (v && Array.isArray(v.defs) && v.defs.length > 0) return;
            }
            if (hasContextualType(node.parent)) return;
            const key = node.key;
            const name =
              !node.computed && key && key.type === "Identifier"
                ? key.name
                : !node.computed && key && key.type === "Literal"
                  ? String(key.value)
                  : "?";
            context.report({
              node: node.value,
              messageId: "implicitAny",
              data: { name, value: kind },
            });
          },
        };
      },
    },

    /* ---- 被移除的动态特性 ---------------------------------------- */

    // 函数重载：出现“无函数体的签名声明”后又有同名声明/实现
    "no-function-overload": {
      meta: {
        type: "problem",
        docs: { description: "禁止函数/方法重载（STS 不支持）" },
        schema: [],
        messages: { overload: "STS 不支持函数重载（同名的多个签名或实现）" },
      },
      create(context) {
        /** @type {Set<string>} 已出现过的“无函数体签名”的名字 */
        const declared = new Set();
        const keyName = (n) =>
          n && !n.computed && n.key && n.key.type === "Identifier" ? n.key.name : null;

        function onDeclare(node, name) {
          if (!name) return;
          if (declared.has(name)) context.report({ node, messageId: "overload" });
          else declared.add(name);
        }
        function onImplement(node, name) {
          if (name && declared.has(name)) context.report({ node, messageId: "overload" });
        }
        return {
          TSDeclareFunction: (n) => onDeclare(n, n.id && n.id.name),
          TSDeclareMethod: (n) => onDeclare(n, keyName(n)),
          FunctionDeclaration: (n) => onImplement(n, n.id && n.id.name),
          MethodDefinition: (n) => onImplement(n, keyName(n)),
        };
      },
    },

    // 泛型函数作为值：restrictions.md「已解除限制」区（pxt #4782 / #5916，2018 起），
    // pxt 13.2.1/13.2.5 实测 `let f = id`、`apply(id, 4)` 均编译通过，
    // 但官方 STS 草案仍写「generic functions cannot be used as values」→ warn。
    "no-generic-function-value": {
      meta: {
        type: "suggestion",
        docs: { description: "泛型函数作值：实测已支持，按 restrictions.md 给出警告" },
        schema: [],
        messages: {
          asValue:
            "泛型函数作为值（赋给变量或作实参）：pxt 13.x 实测编译通过，" +
            "但官方 STS 文档仍列为不支持 → 警告",
          exprAsValue:
            "泛型函数表达式被当作值使用：pxt 13.x 实测可用，官方 STS 文档仍列为不支持 → 警告（可直接调用它）",
        },
      },
      create(context) {
        const sourceCode = context.sourceCode || context.getSourceCode();
        /** @type {Set<string>} 名字绑定到“泛型函数”的标识符 */
        const genericNames = new Set();

        const isGenericFnExpr = (n) =>
          !!n &&
          (n.type === "FunctionExpression" || n.type === "ArrowFunctionExpression") &&
          !!n.typeParameters;

        function collect() {
          walk(sourceCode.ast, (n) => {
            if (n.type === "FunctionDeclaration" && n.typeParameters && n.id) {
              genericNames.add(n.id.name);
            }
            if (
              n.type === "VariableDeclarator" &&
              n.id &&
              n.id.type === "Identifier" &&
              isGenericFnExpr(n.init)
            ) {
              genericNames.add(n.id.name);
            }
          });
        }

        // 泛型函数表达式：只有被“直接调用”时才允许
        function checkFnExpr(node) {
          if (!node.typeParameters) return; // 非泛型函数表达式不关心
          const p = node.parent;
          if (p && (p.type === "CallExpression" || p.type === "NewExpression") && p.callee === node) {
            return;
          }
          context.report({ node, messageId: "exprAsValue" });
        }

        return {
          Program() {
            collect();
          },
          FunctionExpression: checkFnExpr,
          ArrowFunctionExpression: checkFnExpr,
          Identifier(node) {
            if (!genericNames.has(node.name)) return;
            const p = node.parent;
            if (!p) return;
            if (p.id === node) return;                         // 各种声明处的标识符
            if (p.key === node && !p.computed) return;         // 属性名 / 方法名
            if (p.property === node && !p.computed) return;    // obj.foo 的 foo
            if (p.local === node) return;                      // 导入/导出说明符
            if (p.type === "TSTypeReference" && p.typeName === node) return; // 类型引用
            if (Array.isArray(p.params) && p.params.includes(node)) return;  // 形参
            if (p.type === "LabeledStatement" && p.label === node) return;
            if ((p.type === "CallExpression" || p.type === "NewExpression") && p.callee === node) {
              return; // 直接调用 f(...) 是允许的
            }
            context.report({ node, messageId: "asValue" });
          },
        };
      },
    },

    // 嵌套函数不能是泛型的：官方 STS 草案 sts.md「nested functions cannot be generic」、
    // language.md「nested generic functions」；但 pxt 13.2.1/13.2.5 实测
    // （探针：外层泛型函数内声明 inner<U>）编译通过 → 按 restrictions.md:40 默认 warn。
    "no-nested-generic-function": {
      meta: {
        type: "suggestion",
        docs: { description: "嵌套函数不能声明类型参数（官方文档限制；实测已放行 → 警告）" },
        schema: [],
        messages: {
          nested:
            "嵌套函数 {{name}} 声明了类型参数：官方 STS 文档（sts.md §Generics）禁止 nested " +
            "functions 是泛型的，pxt 13.x 实测已放行 → 警告",
        },
      },
      create(context) {
        const isFunction = (n) =>
          !!n &&
          (n.type === "FunctionDeclaration" ||
            n.type === "FunctionExpression" ||
            n.type === "ArrowFunctionExpression");
        const check = (node) => {
          if (!node.typeParameters || node.typeParameters.length === 0) return;
          for (let p = node.parent; p; p = p.parent) {
            if (p.type === "Program") return; // 顶层 → 不是嵌套
            if (isFunction(p)) {
              context.report({ node, messageId: "nested", data: { name: fnName(node) } });
              return;
            }
          }
        };
        return {
          FunctionDeclaration: check,
          FunctionExpression: check,
          ArrowFunctionExpression: check,
        };
      },
    },

    /* ---- 值的使用：方法 / 类 / 对象字面量方法（编译器实测报错 → error） ---- */

    // 方法当值：pxt 实测 TS9211「cannot use method as lambda; did you forget '()' ?」
    // （emitter.ts:2057，源码注释称运行时已支持、暂未放开）。实例/静态/接口方法均复现。
    "no-method-as-value": {
      meta: {
        type: "problem",
        docs: { description: "禁止把类/接口的方法当值使用（pxt 报错 TS9211）" },
        schema: [],
        messages: {
          method:
            "不能把方法 '{{name}}' 当值使用（pxt 13.2.1 实测 TS9211：cannot use method as lambda；" +
            "did you forget '()' ?）；请直接调用它，或把方法本身写成箭头函数属性",
        },
      },
      create(context) {
        const sourceCode = context.sourceCode || context.getSourceCode();
        /** @type {Set<string>} 类方法 / 对象字面量方法 / 接口方法的名字（不含 get/set 访问器） */
        const methodNames = new Set();
        /** @type {Map<string, any>} 变量名 → 它在本文件里初始化的对象字面量（用于排除同名普通属性） */
        const objLitVars = new Map();

        const keyName = (n) =>
          n && !n.computed && n.key && n.key.type === "Identifier" ? n.key.name : null;

        // 该对象表达式里是否有“同名的普通属性”（如 { m: someFn }）—— 那是属性值，不是方法
        function hasPlainProp(objExpr, name) {
          if (!objExpr || objExpr.type !== "ObjectExpression") return false;
          return (objExpr.properties || []).some(
            (p) => p.type === "Property" && !p.method && !p.computed && keyName(p) === name,
          );
        }

        function collect() {
          walk(sourceCode.ast, (n) => {
            if (n.type === "MethodDefinition") {
              if (n.kind !== "get" && n.kind !== "set") {
                const k = keyName(n);
                if (k) methodNames.add(k);
              }
            } else if (n.type === "Property" && n.method) {
              const k = keyName(n);
              if (k) methodNames.add(k);
            } else if (n.type === "TSPropertySignature" && n.method) {
              const k = keyName(n);
              if (k) methodNames.add(k);
            } else if (
              n.type === "VariableDeclarator" &&
              n.id &&
              n.id.type === "Identifier" &&
              n.init &&
              n.init.type === "ObjectExpression"
            ) {
              objLitVars.set(n.id.name, n.init);
            }
          });
        }

        return {
          Program() {
            collect();
          },
          MemberExpression(node) {
            let name = null;
            if (!node.computed && node.property.type === "Identifier") name = node.property.name;
            else if (
              node.computed &&
              node.property.type === "Literal" &&
              typeof node.property.value === "string"
            ) {
              name = node.property.value;
            }
            if (!name || !methodNames.has(name)) return;
            // 只报“该属性访问本身被当作值”的场合：const f = obj.m; / return obj.m; / h(obj.m) ……
            // obj.m(...) 直接调用、语句里的 receiver 等由 isValueUse 排除。
            if (!isValueUse(node)) return;
            // 排除同名的普通属性（对象字面量直接展开、或变量初始化为对象字面量）
            if (hasPlainProp(node.object, name)) return;
            if (node.object.type === "Identifier") {
              const lit = objLitVars.get(node.object.name);
              if (lit && hasPlainProp(lit, name)) return;
            }
            context.report({ node: node.property, messageId: "method", data: { name } });
          },
        };
      },
    },

    // 类当值：pxt 实测 TS9235「Unknown or undeclared identifier」（emitter.ts:1853 的
    // emitIdentifier 只放行 变量/形参/函数声明/undefined），类表达式则 TS9202。
    "no-class-as-value": {
      meta: {
        type: "problem",
        docs: { description: "禁止把类当值使用、禁止类表达式（pxt 报错 TS9235 / TS9202）" },
        schema: [],
        messages: {
          classValue:
            "不能把类 '{{name}}' 当值使用（pxt 13.2.1 实测 TS9235：Unknown or undeclared " +
            "identifier）；请直接 new {{name}}(...) 或在类型位置引用",
          classExpr: "STS 不支持类表达式（pxt 13.2.1 实测 TS9202）；请写成 class C {} 声明",
        },
      },
      create(context) {
        const sourceCode = context.sourceCode || context.getSourceCode();
        /** @type {Map<string, any>} 本文件中的类名 → 类声明 */
        const classes = new Map();

        function collect() {
          walk(sourceCode.ast, (n) => {
            if (n.type === "ClassDeclaration" && n.id && n.id.name) classes.set(n.id.name, n);
          });
        }

        return {
          Program() {
            collect();
          },
          ClassExpression(node) {
            context.report({ node, messageId: "classExpr" });
          },
          Identifier(node) {
            const cls = classes.get(node.name);
            if (!cls) return;
            // memberObject:false → `A.staticField` / `A.m()` 里的 A 不算“类当值”
            if (!isValueUse(node, { memberObject: false })) return;
            // 同名变量遮蔽（内层 let C = ...）时不是在引用类
            const v = findVariable(sourceCode, node, node.name);
            if (v && Array.isArray(v.defs) && v.defs.length > 0) {
              if (!v.defs.some((d) => d.node && d.node.type === "ClassDeclaration")) return;
            }
            context.report({ node, messageId: "classValue", data: { name: node.name } });
          },
        };
      },
    },

    // 对象字面量方法简写：pxt 实测定义处即报 TS9200（不是“当值”的问题）。
    // 注意：属性形式的函数值 { m: function () {} } / { cb: () => {} } 是允许的（探针通过）。
    "no-object-literal-method": {
      meta: {
        type: "problem",
        docs: { description: "禁止对象字面量方法简写 { m() {} }（pxt 报错 TS9200）" },
        schema: [],
        messages: {
          method:
            "对象字面量方法简写 {{name}}(){} 在 pxt 中定义处即报错（13.2.1 实测 TS9200）" +
            "；请改写成 {{name}}: function () {} 或改用类的方法",
        },
      },
      create(context) {
        const keyName = (n) =>
          n && !n.computed && n.key && n.key.type === "Identifier" ? n.key.name : "()";
        return {
          Property(node) {
            if (!node.method) return;
            if (node.kind === "get" || node.kind === "set") return;
            context.report({ node, messageId: "method", data: { name: keyName(node) } });
          },
        };
      },
    },

    /* ---- 函数参数个数 -------------------------------------------- */
    // 资料出处（详见 restrictions.md「函数参数个数」与「已解除限制」两节）：
    //  * 官方语言说明 makecode.com/language（源码 pxt/docs/language.md）曾写
    //    “passing functions (with up to 3 arguments) as values”——即**函数作值最多 3 个参数**。
    //    但该限制属于 2018 年 pxt #4782「lambda functions with more than three arguments」
    //    已解除的特性；restrictions.md:43 据此改为「不再限制参数个数（但仍存在一定风险）」。
    //    pxt 13.2.1/13.2.5 实测：4 参 lambda 存进变量、传给用户函数（含具名函数与内联箭头）
    //    均编译通过，pxt 自带回归 tests/errors-test/cases/many-args-lambda.ts 也标了 “ok now”。
    //    → 因此规则保留 3 作为“风险提示线”，但级别降为 warn。
    //  * 普通函数定义（直接调用）**没有**参数个数上限（同一份文档与编译器均无检查，
    //    MakeCode 自己的 music.createSoundEffect(...) 就是 8 个参数）；仓库里能查到的数字
    //    （shim 函数 4、引用计数掩码 8、bind 桩 maxArgs=12）都不适用于普通函数定义。
    //  * 内置函数不能作为值使用（编译器 9207），且声明都在被 ignore 的 .d.ts / pxt_modules 中，
    //    所以两条规则天然只作用于用户自己的函数；必要时用 ignore 名单再排除。

    // ① 普通函数定义的参数个数：STS 无硬上限 → 默认不报告，配置 max 后才生效
    "max-params": {
      meta: {
        type: "suggestion",
        docs: {
          description:
            "限制普通函数定义的形参个数（STS 对普通函数没有硬上限，需配置 max 才会报告）",
        },
        schema: [
          {
            type: "object",
            properties: {
              max: { type: "integer", minimum: 0 },
              ignore: { type: "array", items: { type: "string" } },
            },
            additionalProperties: false,
          },
        ],
        messages: {
          tooMany:
            "函数 '{{name}}' 定义了 {{count}} 个形参，超过配置的上限 {{max}} 个" +
            "（注意：这只是风格约束，STS 对普通函数的参数个数并无硬限制）",
        },
      },
      create(context) {
        const opts = context.options[0] || {};
        const max = opts.max;
        const ignore = opts.ignore || [];
        if (max == null) return {}; // 没配置 max → 默认不报告

        const report = (node) => {
          const name = fnName(node);
          if (ignore.includes(name)) return; // MakeCode 内置函数名单
          const count = countParams(node);
          if (count > max) {
            context.report({
              node,
              messageId: "tooMany",
              data: { name, count: String(count), max: String(max) },
            });
          }
        };

        return {
          FunctionDeclaration(node) {
            if (!node.body) return; // 无函数体的重载签名不重复报告
            report(node);
          },
          FunctionExpression: report,
          ArrowFunctionExpression: report,
        };
      },
    },

    // ② 函数作为值使用时的参数个数：历史上限 3（已解除）→ warn 级的风险提示
    "max-params-as-value": {
      meta: {
        type: "suggestion",
        docs: {
          description:
            "函数作为值使用时的形参个数提示（历史上限 3，pxt 13.x 实测已放行，故为 warn）",
        },
        schema: [
          {
            type: "object",
            properties: {
              max: { type: "integer", minimum: 0 },
              ignore: { type: "array", items: { type: "string" } },
            },
            additionalProperties: false,
          },
        ],
        messages: {
          tooMany:
            "函数 '{{name}}' 有 {{count}} 个形参却被当作值使用（历史上限为 3 个）" +
            "；pxt 13.2.1 实测已放行，但绑定/装箱仍存在一定风险 → 警告" +
            "（restrictions.md:43「不再限制参数个数，但实际还存在一定风险」）",
        },
      },
      create(context) {
        const opts = context.options[0] || {};
        const max = opts.max == null ? 3 : opts.max;
        const ignore = opts.ignore || [];
        const sourceCode = context.sourceCode || context.getSourceCode();

        /** @type {Map<string, number>} 本文件中具名函数声明的形参个数 */
        const declared = new Map();

        const reportIfTooMany = (node, name, count) => {
          if (ignore.includes(name)) return; // MakeCode 内置函数名单
          if (count > max) {
            context.report({
              node,
              messageId: "tooMany",
              data: { name, count: String(count), max: String(max) },
            });
          }
        };

        return {
          Program() {
            walk(sourceCode.ast, (n) => {
              if (n.type === "FunctionDeclaration" && n.id && n.body) {
                declared.set(n.id.name, countParams(n));
              }
            });
          },

          // 具名函数被当值用：const g = f; / print(f); / return f; / { cb: f } ……
          Identifier(node) {
            if (!declared.has(node.name)) return;
            if (!isValuePosition(node)) return;
            reportIfTooMany(node, node.name, declared.get(node.name));
          },

          // 内联的函数表达式 / 箭头函数：存进变量、当实参、当属性值……即为函数值
          FunctionExpression(node) {
            if (isFnExprUsedAsValue(node)) reportIfTooMany(node, fnName(node), countParams(node));
          },
          ArrowFunctionExpression(node) {
            if (isFnExprUsedAsValue(node)) reportIfTooMany(node, fnName(node), countParams(node));
          },
        };
      },
    },

    // this 只能在类的方法内部使用
    "no-this-outside-class": {
      meta: {
        type: "problem",
        docs: { description: "禁止在类方法之外使用 this" },
        schema: [],
        messages: { invalid: "STS 中 this 只能用于类的方法内部" },
      },
      create(context) {
        const report = (node) => context.report({ node, messageId: "invalid" });
        return {
          ThisExpression(node) {
            let cur = node;
            while (cur.parent) {
              const p = cur.parent;
              if (p.type === "ArrowFunctionExpression") {
                cur = p; // 箭头函数继承外层 this，继续向外找
                continue;
              }
              if (p.type === "FunctionDeclaration" || p.type === "FunctionExpression") {
                const gp = p.parent;
                if (gp && gp.type === "MethodDefinition" && gp.parent && gp.parent.type === "ClassBody") {
                  return; // 类的方法内部，合法
                }
                report(node);
                return;
              }
              cur = p;
            }
            report(node); // 顶层 this
          },
        };
      },
    },

    // 禁止访问 prototype
    "no-prototype-access": {
      meta: {
        type: "problem",
        docs: { description: "禁止访问 prototype 属性（STS 不支持原型继承）" },
        schema: [],
        messages: { forbidden: "STS 不允许访问 prototype 属性" },
      },
      create(context) {
        const report = (node) => context.report({ node, messageId: "forbidden" });
        return {
          MemberExpression(node) {
            if (!node.computed && node.property.type === "Identifier" && node.property.name === "prototype") {
              report(node);
            } else if (node.computed && node.property.type === "Literal" && node.property.value === "prototype") {
              report(node);
            }
          },
        };
      },
    },

    /* ---- 动态计算的属性 ------------------------------------------ */

    // obj[key] 形式的动态属性访问
    // 注意：ESLint 无法拿到类型信息，不能区分“数组下标 arr[i]（允许）”与
    // “对象动态键 obj[key]（禁止）”。因此默认按 warn 报告，并提供两个选项：
    //   allowNumericLiteralKeys: 允许 arr[0] 这种数字字面量下标（默认 true）
    //   allowKnownArrays:        允许“可推断为数组”的变量的下标访问（默认 true）
    "no-dynamic-member-access": {
      meta: {
        type: "problem",
        docs: { description: "禁止 obj[key] 形式的动态属性访问" },
        schema: [
          {
            type: "object",
            properties: {
              allowNumericLiteralKeys: { type: "boolean" },
              allowKnownArrays: { type: "boolean" },
            },
            additionalProperties: false,
          },
        ],
        messages: {
          dynamic:
            "obj[key] 动态属性访问：restrictions.md:13 仍将其列为不支持，" +
            "但 pxt 13.2.1 实测 `obj[k]` 读取编译通过 → 保持 warn；" +
            "ESLint 无法区分数组下标与对象动态键，如确认是数组下标可把变量声明为数组类型",
        },
      },
      create(context) {
        const opts = context.options[0] || {};
        const allowNumeric = opts.allowNumericLiteralKeys !== false;
        const allowArrays = opts.allowKnownArrays !== false;
        /** @type {Set<string>} 可推断为数组的变量名 */
        const arrayNames = new Set();

        const isArrayType = (t) =>
          !!t &&
          (t.type === "TSArrayType" ||
            (t.type === "TSTypeReference" &&
              t.typeName &&
              t.typeName.type === "Identifier" &&
              t.typeName.name === "Array"));

        function collect() {
          walk(context.sourceCode.ast, (n) => {
            if (n.type === "VariableDeclarator" && n.id && n.id.type === "Identifier") {
              if (n.init && n.init.type === "ArrayExpression") {
                arrayNames.add(n.id.name);
                return;
              }
              const ta = n.id.typeAnnotation && n.id.typeAnnotation.typeAnnotation;
              if (isArrayType(ta)) arrayNames.add(n.id.name);
            }
          });
        }

        return {
          Program() {
            if (allowArrays) collect();
          },
          MemberExpression(node) {
            if (!node.computed) return;
            if (allowNumeric && node.property.type === "Literal" && typeof node.property.value === "number") {
              return;
            }
            if (allowArrays && node.object.type === "Identifier" && arrayNames.has(node.object.name)) {
              return;
            }
            context.report({ node, messageId: "dynamic" });
          },
        };
      },
    },

    // 计算属性名：{ [key]: value }、class { [key]() {} }
    // restrictions.md:44/46：已解除限制（pxt 实测通过）→ warn。
    "no-computed-property-name": {
      meta: {
        type: "suggestion",
        docs: { description: "计算属性名：实测已支持，按 restrictions.md 给出警告" },
        schema: [],
        messages: {
          forbidden:
            "计算属性名 { [dynamicKey]: value }：pxt 13.x 实测编译通过，" +
            "但官方 STS 文档曾将其列为不支持 → 警告",
        },
      },
      create(context) {
        const check = (node) => {
          if (node.computed) context.report({ node, messageId: "forbidden" });
        };
        return {
          Property: check,
          MethodDefinition: check,
          PropertyDefinition: check,
        };
      },
    },

    // 简写属性：restrictions.md:50 已解除限制（pxt 实测通过）→ warn。
    "no-shorthand-property": {
      meta: {
        type: "suggestion",
        docs: { description: "简写属性：实测已支持，按 restrictions.md 给出警告" },
        schema: [],
        messages: {
          forbidden:
            "简写属性 { a, b: 1 }：pxt 13.x 实测编译通过，" +
            "但官方 STS 文档曾将其列为不支持 → 警告（如需统一风格可写全 { a: a }）",
        },
      },
      create(context) {
        return {
          Property(node) {
            if (node.shorthand) context.report({ node, messageId: "forbidden" });
          },
        };
      },
    },

    // 对象/数组解构（声明处与赋值处）：restrictions.md:45 已解除限制（网页端实测通过）→ warn。
    // 例外（restrictions.md:45 补充）：**数组解构作形参** 在 pxt 13.2.1/13.2.5 都会编译失败
    //   TS9204（emitter.ts:3207 形参解构只有 ObjectBindingPattern 分支，数组绑定变量
    //   从未 mkLocal → lookupCell 抛错），因此它走 no-restricted-syntax 的 error 选择器；
    //   对象解构作形参实测可用，故本规则不检查形参（只查声明与赋值）。
    "no-destructuring": {
      meta: {
        type: "suggestion",
        docs: { description: "对象/数组解构（声明处）：实测已支持，按 restrictions.md 给出警告" },
        schema: [],
        messages: {
          decl:
            "{{kind}}解构：pxt 13.x 实测编译通过（restrictions.md:45 已解除限制）→ 警告" +
            "；注意数组解构不能用作形参（会报 TS9204）",
        },
      },
      create(context) {
        const check = (node) => {
          const t = node && node.type;
          if (t !== "ObjectPattern" && t !== "ArrayPattern") return;
          context.report({
            node,
            messageId: "decl",
            data: { kind: t === "ObjectPattern" ? "对象" : "数组" },
          });
        };
        return {
          VariableDeclarator(node) {
            check(node.id);
          },
          AssignmentExpression(node) {
            check(node.left);
          },
        };
      },
    },

    // delete：restrictions.md:49 已解除限制（对对象字面量/Map 可用）→ warn；
    // 但删除类实例属性或数组元素仍会报 TS9277（emitter.ts:3362「'delete' not supported on class types」）。
    "no-delete": {
      meta: {
        type: "suggestion",
        docs: { description: "delete：对象上可用、类/数组上报错，按 restrictions.md 给出警告" },
        schema: [],
        messages: {
          forbidden:
            "delete：对对象字面量可用（restrictions.md:49 已解除限制），" +
            "但删除类实例属性/数组元素会报 pxt 错误 TS9277 → 警告",
        },
      },
      create(context) {
        return {
          UnaryExpression(node) {
            if (node.operator === "delete") context.report({ node, messageId: "forbidden" });
          },
        };
      },
    },

    /* ---- 现代语言特性 -------------------------------------------- */

    // 禁止生成器 function* 与 yield
    "no-generator": {
      meta: {
        type: "problem",
        docs: { description: "禁止生成器函数" },
        schema: [],
        messages: {
          func: "STS 不支持生成器函数（function*）",
          yield: "STS 不支持 yield",
        },
      },
      create(context) {
        const checkFn = (node) => {
          if (node.generator) context.report({ node, messageId: "func" });
        };
        return {
          FunctionDeclaration: checkFn,
          FunctionExpression: checkFn,
          YieldExpression: (node) => context.report({ node, messageId: "yield" }),
        };
      },
    },

    // 禁止 async/await
    "no-async": {
      meta: {
        type: "problem",
        docs: { description: "禁止 async/await" },
        schema: [],
        messages: {
          func: "STS 不支持 async 函数",
          await: "STS 不支持 await",
        },
      },
      create(context) {
        const checkFn = (node) => {
          if (node.async) context.report({ node, messageId: "func" });
        };
        return {
          FunctionDeclaration: checkFn,
          FunctionExpression: checkFn,
          ArrowFunctionExpression: checkFn,
          AwaitExpression: (node) => context.report({ node, messageId: "await" }),
        };
      },
    },

    // 禁止基于文件的模块：import / 文件级 export / require / import.meta
    // （命名空间内部的 export 是允许的）
    "no-file-modules": {
      meta: {
        type: "problem",
        docs: { description: "禁止 ES 模块语法，使用 namespace 代替" },
        schema: [],
        messages: {
          import: "STS 不支持基于文件的模块（import），请使用 namespace",
          exportTop: "STS 只支持命名空间内部的 export，不支持文件级 export",
          require: "STS 不支持 require()",
          importMeta: "STS 不支持 import.meta",
        },
      },
      create(context) {
        const report = (node, messageId) => context.report({ node, messageId });
        return {
          ImportDeclaration: (n) => report(n, "import"),
          ImportExpression: (n) => report(n, "import"),
          ExportDefaultDeclaration: (n) => report(n, "exportTop"),
          ExportAllDeclaration: (n) => report(n, "exportTop"),
          ExportNamedDeclaration: (n) => {
            if (!insideNamespace(n)) report(n, "exportTop");
          },
          TSExportAssignment: (n) => {
            if (!insideNamespace(n)) report(n, "exportTop");
          },
          MetaProperty: (n) => {
            if (n.meta && n.meta.name === "import") report(n, "importMeta");
          },
          CallExpression: (n) => {
            if (n.callee.type === "Identifier" && n.callee.name === "require") {
              report(n, "require");
            }
          },
        };
      },
    },

    // for...of：restrictions.md 中为“不建议（警告）”，单独成规则便于调整级别
    "no-for-of": {
      meta: {
        type: "suggestion",
        docs: { description: "不建议使用 for...of（按 restrictions.md 给出警告）" },
        schema: [],
        messages: { forbidden: "restrictions.md：不建议使用 for...of，请优先使用普通 for 循环" },
      },
      create(context) {
        return {
          ForOfStatement(node) {
            context.report({ node, messageId: "forbidden" });
          },
        };
      },
    },

    /* ---- 其余动态特性 -------------------------------------------- */

    // 禁止 arguments 对象
    "no-arguments": {
      meta: {
        type: "problem",
        docs: { description: "禁止 arguments 对象" },
        schema: [],
        messages: { forbidden: "STS 不支持 arguments 对象" },
      },
      create(context) {
        return {
          Identifier(node) {
            if (node.name !== "arguments") return;
            const p = node.parent;
            if (!p) return;
            if (p.id === node) return; // 重新声明同名变量
            if (p.property === node && !p.computed) return; // foo.arguments
            if (p.key === node && !p.computed) return; // { arguments: ... }
            if (p.type === "TSTypeReference" && p.typeName === node) return;
            context.report({ node, messageId: "forbidden" });
          },
        };
      },
    },

    // 禁止 .apply（可选：把 call / bind 加入 methods 列表）
    "no-apply": {
      meta: {
        type: "problem",
        docs: { description: "禁止函数的 .apply 方法" },
        schema: [
          {
            type: "object",
            properties: { methods: { type: "array", items: { type: "string" } } },
            additionalProperties: false,
          },
        ],
        messages: { forbidden: "STS 不支持 .{{method}} 动态调用函数" },
      },
      create(context) {
        const methods = ((context.options[0] || {}).methods) || ["apply"];
        const check = (node) => {
          let name = null;
          if (!node.computed && node.property.type === "Identifier") name = node.property.name;
          else if (node.computed && node.property.type === "Literal" && typeof node.property.value === "string") {
            name = node.property.value;
          }
          if (name && methods.includes(name)) {
            context.report({ node, messageId: "forbidden", data: { method: name } });
          }
        };
        return { MemberExpression: check };
      },
    },

    // new 只能用于类；内置“非类类型”与普通函数不能被 new
    "no-new-non-class": {
      meta: {
        type: "problem",
        docs: { description: "禁止对非类类型使用 new" },
        schema: [],
        messages: {
          builtin: "STS 不允许对内置非类类型使用 new（{{name}}）",
          fn: "STS 的 new 只能用于类，不能 new 普通函数（{{name}}）",
        },
      },
      create(context) {
        /** @type {Set<string>} 本文件中声明的普通函数名 */
        const localFunctions = new Set();
        return {
          Program() {
            walk(context.sourceCode.ast, (n) => {
              if (n.type === "FunctionDeclaration" && n.id) localFunctions.add(n.id.name);
            });
          },
          NewExpression(node) {
            const callee = node.callee;
            if (callee.type !== "Identifier") return; // new foo.Bar() 需要类型信息，无法判断
            if (NON_CLASS_BUILTINS.includes(callee.name)) {
              context.report({ node, messageId: "builtin", data: { name: callee.name } });
            } else if (localFunctions.has(callee.name)) {
              context.report({ node, messageId: "fn", data: { name: callee.name } });
            }
          },
        };
      },
    },

    // 运行时完全不存在的标准库全局对象（Date、Map、JSON……）
    // 名单通过 options.names 配置；依据见 eslint.config.mjs 中的注释。
    "no-unsupported-builtin": {
      meta: {
        type: "problem",
        docs: { description: "禁止使用 STS 运行时不提供的标准库" },
        schema: [
          {
            type: "object",
            properties: {
              names: { type: "array", items: { type: "string" } },
              checkRegexLiterals: { type: "boolean" },
              checkWrapperCalls: { type: "boolean" },
              wrapperNames: { type: "array", items: { type: "string" } },
            },
            additionalProperties: false,
          },
        ],
        messages: {
          builtin: "STS 运行时不提供标准库 {{name}}",
          regex: "STS 运行时不支持正则表达式字面量（RegExp 不存在），可用 includes/indexOf/replace/split 等字符串方法替代",
          wrapperCall:
            "STS 不支持把 {{name}}(...) 当函数调用（它只是命名空间/接口），请用 \"\" + x、parseFloat(x) 等替代",
        },
      },
      create(context) {
        const opts = context.options[0] || {};
        const names = new Set(opts.names || []);
        const wrappers = new Set(
          opts.wrapperNames || ["Number", "String", "Boolean", "Array", "Object", "Function"],
        );
        const checkRegex = opts.checkRegexLiterals !== false;
        const checkWrappers = opts.checkWrapperCalls !== false;
        const sourceCode = context.sourceCode || context.getSourceCode();

        // 该名字是否被用户代码显式声明过（会遮蔽内置）。
        // 注意：作用域分析会按 ecmaVersion 预置 ES 内置全局（Date、Map、JSON……），
        // 这些预置变量没有定义（defs 为空），不能算作“用户声明”，否则永远不会被报告。
        function isUserDeclared(node) {
          try {
            for (let s = sourceCode.getScope(node); s; s = s.upper) {
              if (!s.set || typeof s.set.has !== "function") continue;
              const v = s.set.get(node.name);
              if (!v) continue;
              if (Array.isArray(v.defs) && v.defs.length > 0) return true; // 用户声明 → 遮蔽
              // 预置的 ES 全局（无定义）→ 不是遮蔽，继续向外查找
            }
          } catch (e) {
            /* 无法取得作用域时按内置处理 */
          }
          return false;
        }

        return {
          Identifier(node) {
            if (!names.has(node.name)) return;
            const p = node.parent;
            if (!p) return;
            // 只检查真正的“引用”，跳过声明处与属性名位置
            if (p.id === node) return;
            if (p.key === node && !p.computed) return;
            if (p.property === node && !p.computed) return;
            if (p.local === node || p.exported === node || p.imported === node) return;
            if (p.label === node) return;
            if (Array.isArray(p.params) && p.params.includes(node)) return;
            if (isUserDeclared(node)) return;
            context.report({ node, messageId: "builtin", data: { name: node.name } });
          },
          Literal(node) {
            if (checkRegex && node.regex) context.report({ node, messageId: "regex" });
          },
          CallExpression(node) {
            if (!checkWrappers) return;
            const callee = node.callee;
            if (callee.type !== "Identifier" || !wrappers.has(callee.name)) return;
            if (isUserDeclared(callee)) return;
            context.report({ node: callee, messageId: "wrapperCall", data: { name: callee.name } });
          },
        };
      },
    },
  },
};

/* ------------------------------------------------------------------ *
 * 配置本体
 * ------------------------------------------------------------------ */
export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/*.d.ts", // 纯声明文件，不含运行时代码
      "**/built/**",
      "**/pxt_modules/**",
      "**/.makecode/**",
      "eslint.config.mjs", // 配置文件本身不是 STS 代码
      "pxt/**", // pxt 克隆仓库：查证用的参考资料（编译器源码 + 文档），不是本项目的 STS 代码
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    // 通用：所有被 lint 的文件（包括 .ts）
    rules: {
      // TypeScript 场景下这些由 tsc/编辑器负责，容易误报
      "no-undef": "off",
      "no-unused-vars": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", caughtErrors: "none" }],

      // ---- 声明方式 ----
      "no-var": "error", // 必须使用 let / const
      "prefer-const": "warn",

      // ---- 类型系统限制 ----
      // restrictions.md 已不再列出 Any（且 pxt 13.x 实测 `let a: any = 1` 编译通过）
      // → 降为 warn
      "@typescript-eslint/no-explicit-any": "warn",
      "@typescript-eslint/consistent-type-assertions": [
        "error",
        { assertionStyle: "never" },
      ], // 禁止 as / <T> 类型断言
      "@typescript-eslint/no-namespace": "off", // namespace 是 STS 推荐的模块替代方案

      // ---- 被移除的动态特性 ----
      "no-eval": "error",
      "no-implied-eval": "error", // 禁止 setTimeout("code") 之类的字符串执行
      "no-new-func": "error", // 禁止 new Function
      "no-with": "error",

      // ---- 用 AST 选择器表达的语法级限制 ----
      // 保留的都是 pxt 编译器实测会报错（或 TS 解析器直接拒绝）的语法：
      "no-restricted-syntax": [
        "error",
        // 展开/剩余：实测 TS9202（数组展开）、TS9200（对象展开、剩余参数）
        { selector: "SpreadElement", message: "STS 不支持展开运算符（...）：实测 TS9202/TS9200" },
        { selector: "RestElement", message: "STS 不支持剩余参数/剩余元素（...）：实测 TS9200" },
        // 数组解构作形参：实测 TS9204（emitter.ts:3207 只实现了对象解构形参）→ error。
        // 声明处/赋值处的解构实测可用，由 sts/no-destructuring（warn）负责；
        // 对象解构作形参实测可用，不报。
        {
          selector:
            "FunctionDeclaration > ArrayPattern, FunctionExpression > ArrayPattern, " +
            "ArrowFunctionExpression > ArrayPattern, TSDeclareFunction > ArrayPattern",
          message:
            "数组解构不能用作形参：pxt 13.2.1 实测报错 TS9204（emitter 只实现了对象解构形参）",
        },
        { selector: "ForInStatement", message: "STS 不支持 for...in 循环：实测 TS9202" },
        // 注：三元运算符 ? : 经确认在 STS 中可用，不再禁止
        { selector: "ChainExpression", message: "STS 不支持可选链运算符 ?.：TS 2.6 解析器直接拒绝" },
        {
          selector: "LogicalExpression[operator='??']",
          message: "STS 不支持空值合并运算符 ??：TS 2.6 解析器直接拒绝",
        },
        // 注：对象/数组解构（声明处）与 delete 实测已支持 → 已移出本规则，
        //     改由 sts/no-destructuring、sts/no-delete 以 warn 报告。
      ],
    },
  },

  {
    // STS 自定义规则（内联插件，无需另外安装）
    plugins: { sts: stsPlugin },
    rules: {
      // 类型系统
      // 实测已支持、但官方文档未列 → warn（restrictions.md:40 默认级别）
      "sts/no-union-intersection-types": "warn",
      "sts/no-typeof": "warn",
      // 编译器实测不支持 → error（restrictions.md 待补 void 一节）
      "sts/no-void-expression": "error",
      // 对象字面量属性写成 undefined / null → 编译器推断为 any（TS7018）→ error
      "sts/no-implicit-any-object-property": "error",

      // 动态特性
      "sts/no-function-overload": "error",
      // 实测已支持、官方文档仍列不支持 → warn
      "sts/no-generic-function-value": "warn",
      "sts/no-nested-generic-function": "warn",

      // 值的使用：编译器实测报错 → error
      "sts/no-method-as-value": "error", // TS9211
      "sts/no-class-as-value": "error", // TS9235；类表达式 TS9202
      "sts/no-object-literal-method": "error", // 定义处即 TS9200

      // 函数参数个数（依据见规则内注释 / restrictions.md「函数参数个数」与「已解除限制」）
      // ① 函数作为值使用：历史上限 3 已解除，但仍有风险 → warn（restrictions.md:43）
      "sts/max-params-as-value": ["warn", { max: 3 }],
      // ② 普通函数定义：STS 没有参数个数上限 → 默认不报告；
      //    想启用“超过 4 个参数给警告”，把 "off" 改成 "warn" 即可
      "sts/max-params": ["off", { max: 4 }],

      "sts/no-this-outside-class": "error",
      "sts/no-prototype-access": "error",
      "sts/no-arguments": "error",
      "sts/no-apply": "error",
      "sts/no-new-non-class": "error",
      // 运行时不提供的标准库。
      // 名单依据：pxt 仓库 libs/pxt-common/pxt-core.d.ts（带 no-default-lib="true"，即全部
      // 内置声明）与 pxt-helpers.ts 中均未声明；Date、Map 等已经用户确认。
      // 注意：Math、Array.isArray、Object.keys、String.fromCharCode、parseFloat、parseInt、
      // isNaN、Number.isNaN、randint、console、Buffer 都是受支持的，勿加入本名单。
      // 若你的目标库（如某 target 的 libs）另行声明了下列名字，直接从数组中删除即可。
      "sts/no-unsupported-builtin": [
        "error",
        {
          names: [
            // —— 日期 / 集合 / 异步 / 元编程（确定不存在）——
            "Date", "Map", "Set", "WeakMap", "WeakSet", "WeakRef", "FinalizationRegistry",
            "Promise", "RegExp", "Symbol", "BigInt", "Proxy", "Reflect", "Intl",
            // —— JSON / Error / 二进制（未见于公共库；如有需要请按目标验证）——
            "JSON", "Error", "TypeError", "RangeError", "SyntaxError", "ReferenceError",
            "ArrayBuffer", "DataView",
            "Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array",
            "Int32Array", "Uint32Array", "Float32Array", "Float64Array", "SharedArrayBuffer",
            // —— 定时器 / 浏览器 / Node 宿主全局（嵌入式运行时没有）——
            "setTimeout", "setInterval", "clearTimeout", "clearInterval", "queueMicrotask",
            "requestAnimationFrame", "cancelAnimationFrame",
            "fetch", "XMLHttpRequest", "WebSocket", "alert", "prompt", "confirm",
            "window", "document", "navigator", "localStorage", "sessionStorage",
            "process", "module", "exports", "global", "globalThis",
            // —— URI / 转义函数（公共库未声明）——
            "encodeURI", "decodeURI", "encodeURIComponent", "decodeURIComponent",
            "escape", "unescape",
            // —— 其他 ——
            "Atomics", "WebAssembly", "Generator", "AsyncGenerator",
          ],
          checkRegexLiterals: true, // 正则字面量 /abc/g
          checkWrapperCalls: true, // Number(x)、String(x) 这类包装类型调用
          wrapperNames: ["Number", "String", "Boolean", "Array", "Object", "Function"],
        },
      ],

      // 动态计算的属性 / 解构 / delete —— 均为“实测已支持”类 → warn
      // （注：obj[key] 见 restrictions.md:13，仍列为不支持但实测通过 → 保持 warn）
      "sts/no-computed-property-name": "warn",
      "sts/no-dynamic-member-access": [
        "off",
        { allowNumericLiteralKeys: true, allowKnownArrays: true },
      ],
      "sts/no-shorthand-property": "warn",
      "sts/no-destructuring": "warn", // 声明/赋值处；数组解构作形参走 no-restricted-syntax 的 error
      "sts/no-delete": "warn",

      // 现代语言特性
      "sts/no-generator": "error",
      "sts/no-async": "error",
      "sts/no-file-modules": "error",
      "sts/no-for-of": "warn", // restrictions.md：不建议使用（警告）
      "@typescript-eslint/no-unused-vars": "off"
    },
  },
];
