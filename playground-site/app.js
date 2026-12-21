/*
 * CODE SQUARED — multi-language WebAssembly playground (JTS GO, Python, C, C++, Java).
 *
 * Everything runs in the browser; there is no server and nothing to build.
 * Runtimes are lazy-loaded from the jsDelivr CDN on first use of each
 * language, so this file set stays tiny and runs on static hosting:
 *
 *   JTS GO   built-in interpreter (jts-lang.js) — instant, no download
 *   Python   Pyodide (CPython compiled to WebAssembly)
 *   C / C++  @live-codes/clang-wasm (Clang 22 + LLD compiled to WebAssembly)
 *   Java     @live-codes/java-wasm (javac + TeaVM compiled to WebAssembly)
 *
 * SharedArrayBuffer / COOP-COEP headers are optional: isolated hosts use
 * blocking workers for Python/C/C++, while file:// and plain static hosts
 * use replay-with-input-prefix engines so every language stays interactive.
 */
(function () {
  'use strict';

  /* ---------------- CDN endpoints (pinned versions) ---------------- */
  var PYODIDE_VERSION = '0.27.2';
  var PYODIDE_BASE = 'https://cdn.jsdelivr.net/pyodide/v' + PYODIDE_VERSION + '/full/';
  var CLANG_VERSION = '0.3.0';
  var CLANG_PKG = 'https://cdn.jsdelivr.net/npm/@live-codes/clang-wasm@' + CLANG_VERSION;
  var CLANG_TOOLCHAIN_IIFE = CLANG_PKG + '/dist/clang-wasm-toolchain.global.js';
  var CLANG_BASE_URL = CLANG_PKG + '/assets/';
  var JAVA_VERSION = '0.1.0';
  var JAVA_PKG = 'https://cdn.jsdelivr.net/npm/@live-codes/java-wasm@' + JAVA_VERSION;
  var JAVA_BASE_URL = JAVA_PKG + '/dist/';
  var JAVA_TEAVM_URL = JAVA_BASE_URL + 'teavm/';

  /* ---------------- examples ---------------- */
  var EXAMPLES = {
    jts: {
      hello: { title: 'Hello', code: 'say("Hello, JTS GO!")\nname = ask("What is your name? ")\nsay("Welcome, " + name + "!")' },
      variables: { title: 'Variables & Math', code: 'x = 10\ny = 3\nsay("x + y = " + str(x + y))\nsay("x * y = " + str(x * y))\nsay("x / y = " + str(x / y))\n\npi = 3.14159\nsay("pi type: " + type(pi))' },
      loops: { title: 'Loops', code: 'say("Counting 1 to 5:")\nfor i of 1 to 6\n    say(i)\nend\n\nsay("While loop:")\nn = 3\nwhile n > 0\n    say("n = " + str(n))\n    n = n - 1\nend\nsay("Liftoff!")' },
      functions: { title: 'Functions', code: 'func greet(name)\n    return "Hello, " + name + "!"\nend\n\nfunc factorial(n)\n    if n <= 1\n        return 1\n    end\n    return n * factorial(n - 1)\nend\n\nsay(greet("JTS GO"))\nsay("factorial(5) = " + str(factorial(5)))' },
      lists: { title: 'Lists', code: 'nums = [5, 3, 8, 1, 2]\nsay("Original: " + str(nums))\nnums.sort()\nsay("Sorted: " + str(nums))\nnums.append(9)\nsay("After append: " + str(nums))\nsay("Length: " + str(len(nums)))\n\nsquares = [x * x for x of range(1, 6)]\nsay("Squares: " + str(squares))' },
      dicts: { title: 'Dicts', code: 'person = {"name": "Alice", "age": 30, "lang": "JTS GO"}\nsay(person["name"])\nsay(person["age"])\n\nperson["age"] = 31\nsay("Updated age: " + str(person["age"]))\n\nfor key of person\n    say(str(key) + ": " + str(person[key]))\nend' },
      oop: { title: 'Classes / OOP', code: 'class Animal\n    func init(self, name)\n        self.name = name\n    end\n\n    func speak(self)\n        say(self.name + " makes a sound")\n    end\nend\n\nclass Dog extends Animal\n    func speak(self)\n        say(self.name + " barks!")\n    end\nend\n\na = new Animal("Creature")\nd = new Dog("Rex")\na.speak()\nd.speak()' },
      errors: { title: 'Errors', code: 'try\n    say("Before error")\n    throw "Something went wrong"\ncatch e\n    say("Caught: " + e)\nfinally\n    say("Cleanup always runs")\nend\n\nfunc safe_div(a, b)\n    if b == 0\n        throw "division by zero"\n    end\n    return a / b\nend\n\ntry\n    say(safe_div(10, 2))\n    say(safe_div(10, 0))\ncatch e\n    say("Error: " + e)\nend' },
      ml: { title: 'ML / Tensors', code: 't = tensor([1.0, 2.0, 3.0, 4.0])\nsay("Tensor: " + str(t))\n\nsay("sigmoid(0) = " + str(sigmoid(0)))\nsay("relu(-5) = " + str(relu(-5)))\nsay("relu(5) = " + str(relu(5)))\n\npred = [1.0, 2.0, 3.0]\nactual = [1.1, 2.2, 2.9]\nsay("MSE: " + str(mse(pred, actual)))' },
      scrolls: { title: 'Scrolls (libraries)', code: 'bring math\nbring strings\n\nscores = [88, 72, 95, 60]\nsay("Best: " + str(max_of(scores)))\nsay("Class average: " + str(average(scores)))\nsay("Curve the lowest up to 70: " + str(clamp(min_of(scores), 70, 100)))\nsay(reverse_str("CODE SQUARED"))' },
      complex: { title: 'Complex: shop checkout', code: 'bring math\n\nclass Product\n    func init(self, name, price)\n        self.name = name\n        self.price = price\n    end\nend\n\nfunc checkout(cart)\n    total = 0\n    for item of cart\n        total = total + item.price\n    end\n    return total\nend\n\ncart = []\ncart.append(new Product("pen", 2))\ncart.append(new Product("notebook", 5))\ncart.append(new Product("mug", 8))\n\ntotal = checkout(cart)\nsay("Items: " + str(len(cart)))\nsay("Total: " + str(total))\nsay("With 10 percent discount: " + str(total * 0.9))\n\ntry\n    if len(cart) == 0\n        throw "empty cart"\n    end\n    say("Checkout OK")\ncatch e\n    say("Checkout failed: " + e)\nend' }
    },
    go: {
      hello: { title: 'Hello & input', code: 'package main\n\nimport (\n    "fmt"\n    "sort"\n)\n\nfunc main() {\n    var name string\n    fmt.Print("What is your name? ")\n    fmt.Scan(&name)\n    fmt.Println("Hello, " + name + "!")\n\n    nums := []int{5, 3, 8, 1, 2}\n    sort.Ints(nums)\n    fmt.Println("Sorted:", nums)\n}' },
      fib: { title: 'Fibonacci', code: 'package main\n\nimport "fmt"\n\nfunc fib(n int) int {\n    if n < 2 {\n        return n\n    }\n    return fib(n-1) + fib(n-2)\n}\n\nfunc main() {\n    for i := 0; i < 10; i++ {\n        fmt.Print(fib(i), " ")\n    }\n    fmt.Println()\n}' }
    },
    rust: {
      hello: { title: 'Hello & input', code: 'use std::io::{self, BufRead, Write};\n\nfn main() {\n    let mut name = String::new();\n    print!("What is your name? ");\n    io::stdout().flush().unwrap();\n    io::stdin().lock().read_line(&mut name).unwrap();\n    println!("Hello, {}!", name.trim());\n\n    let mut nums = vec![5, 3, 8, 1, 2];\n    nums.sort();\n    println!("sorted: {:?}", nums);\n}' },
      fib: { title: 'Fibonacci', code: 'fn fib(n: u32) -> u32 {\n    if n < 2 { return n; }\n    fib(n - 1) + fib(n - 2)\n}\n\nfn main() {\n    for i in 0..10 {\n        print!("{} ", fib(i));\n    }\n    println!();\n}' }
    },
    typescript: {
      hello: { title: 'Hello', code: 'function greet(name: string): string {\n  return "Hello, " + name + "!";\n}\n\nconst name: string = "world";\nconsole.log(greet(name));\n\nconst nums: number[] = [5, 3, 8, 1, 2];\nnums.sort((a, b) => a - b);\nconsole.log("sorted:", nums);' },
      fib: { title: 'Fibonacci', code: 'function fib(n: number): number {\n  return n < 2 ? n : fib(n - 1) + fib(n - 2);\n}\n\nfor (let i = 0; i < 10; i++) {\n  process.stdout.write(fib(i) + " ");\n}\nconsole.log();' }
    },
    php: {
      hello: { title: 'Hello & input', code: '<?php\nfunction fib($n) { return $n < 2 ? $n : fib($n - 1) + fib($n - 2); }\n$nums = [5, 3, 8, 1, 2];\nsort($nums);\necho "sorted: " . implode(", ", $nums) . "\\n";\necho "fib(10) = " . fib(10) . "\\n";\necho "What is your name? ";\n$name = trim(fgets(STDIN));\necho "Hello, " . $name . "!\\n";' },
      fib: { title: 'Fibonacci', code: '<?php\nfunction fib($n) { return $n < 2 ? $n : fib($n - 1) + fib($n - 2); }\nfor ($i = 0; $i < 10; $i++) {\n  echo fib($i) . " ";\n}\necho "\\n";' }
    },
    kotlin: {
      hello: { title: 'Hello', code: 'fun main() {\n    println("Hello, Kotlin!")\n    val nums = listOf(5, 3, 8, 1, 2)\n    println("sorted: " + nums.sorted())\n}' },
      fib: { title: 'Fibonacci', code: 'fun fib(n: Int): Int = if (n < 2) n else fib(n - 1) + fib(n - 2)\n\nfun main() {\n    for (i in 0 until 10) print(fib(i).toString() + " ")\n    println()\n}' }
    },
    r: {
      hello: { title: 'Vectors & stats', code: 'x <- c(5, 3, 8, 1, 2)\ncat("sorted:", sort(x), "\\n")\ncat("mean:", mean(x), "\\n")\ncat("sum:", sum(x), "\\n")\ndf <- data.frame(name = c("Ada", "Bob"), score = c(92, 81))\nprint(df)' },
      plot: { title: 'Plot: histogram & curve', code: 'x <- rnorm(200, mean = 50, sd = 10)\nhist(x, col = "#4c8dff", main = "Histogram", xlab = "value")\ncurve(dnorm(x, mean = 50, sd = 10) * 200 * 10, add = TRUE, col = "#e04536", lwd = 2)\n' },
      input: { title: 'Input & functions', code: 'name <- readline("What is your name? ")\ncat("Hello,", name, "!\\n")\ngreet <- function(who) paste("Welcome,", who)\ncat(greet(name), "\\n")' },
      fib: { title: 'Fibonacci', code: 'fib <- function(n) { if (n < 2) return(n); fib(n - 1) + fib(n - 2) }\nfor (i in 0:9) { cat(fib(i), " ") }\ncat("\\n")' }
    },
    scala: {
      hello: { title: 'Hello', code: '@main def hello() = {\n  val nums = List(5, 3, 8, 1, 2)\n  println("sorted: " + nums.sorted)\n  println("Hello, Scala!")\n}' },
      fib: { title: 'Fibonacci', code: 'def fib(n: Int): Int = if (n < 2) n else fib(n - 1) + fib(n - 2)\n\n@main def run() = {\n  for (i <- 0 until 10) print(fib(i) + " ")\n  println()\n}' }
    },
    sql: {
      hello: { title: 'Query a table', code: 'CREATE TABLE t(id INTEGER, name TEXT);\nINSERT INTO t VALUES (1, \'Ada\'), (2, \'Bob\'), (3, \'Carol\');\nSELECT * FROM t ORDER BY id;\nSELECT COUNT(*) AS n FROM t;\n' },
      join: { title: 'Join & aggregate', code: 'CREATE TABLE dept(id INTEGER, name TEXT);\nINSERT INTO dept VALUES (1, \'Engineering\'), (2, \'Sales\');\nCREATE TABLE emp(id INTEGER, name TEXT, dept_id INTEGER, salary INTEGER);\nINSERT INTO emp VALUES (1, \'Ada\', 1, 92), (2, \'Bob\', 2, 81), (3, \'Carol\', 1, 88);\nSELECT e.name, d.name AS dept, e.salary FROM emp e JOIN dept d ON e.dept_id = d.id ORDER BY e.salary DESC;\n' }
    },
    oracle: {
      hello: { title: 'Oracle-dialect (translated to SQLite)', code: 'SELECT NVL(NULL, \'x\') AS v FROM DUAL;\nSELECT SYSDATE AS d FROM DUAL;\nSELECT UPPER(\'hello world\') AS u FROM DUAL;\n' },
      table: { title: 'Dual table', code: 'SELECT 1 + 1 AS two FROM DUAL;\nSELECT \'CODE SQUARED\' AS msg FROM DUAL;\n' }
    },
    angular: {
      hello: { title: 'Hello AngularJS', code: "angular.module('csApp', []).controller('csCtrl', ['$scope', function($scope) {\n  $scope.name = 'world';\n  $scope.greet = function() { return 'Hello, ' + $scope.name + '!'; };\n}]);\n\n<div ng-controller=\"csCtrl\">\n  <h1>{{ greet() }}</h1>\n  <input ng-model=\"name\" placeholder=\"Type a name\" />\n  <p>Hello, {{ name }}!</p>\n</div>" },
      list: { title: 'Todo list', code: "angular.module('csApp', []).controller('csCtrl', ['$scope', function($scope) {\n  $scope.items = ['Learn AngularJS', 'Build something'];\n  $scope.newItem = '';\n  $scope.add = function() {\n    var v = $scope.newItem.trim();\n    if (v) { $scope.items.push(v); $scope.newItem = ''; }\n  };\n}]);\n\n<div ng-controller=\"csCtrl\">\n  <h2>Todo</h2>\n  <input ng-model=\"newItem\" placeholder=\"New item\" />\n  <button ng-click=\"add()\">Add</button>\n  <ul>\n    <li ng-repeat=\"item in items\">{{ item }}</li>\n  </ul>\n</div>" }
    },
    pypy: {
      hello: { title: 'Hello & input', code: 'name = input("What is your name? ")\nprint(f"Hello, {name}!")\n\nx = int(input("Enter a number: "))\nprint(f"{x} squared is {x * x}")' },
      fib: { title: 'Fibonacci', code: 'def fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a\n\nprint([fib(i) for i in range(10)])' }
    },
    python: {
      hello: { title: 'Hello & input', code: 'name = input("What is your name? ")\nprint(f"Hello, {name}!")\n\nx = int(input("Enter a number: "))\nprint(f"{x} squared is {x * x}")' },
      fib: { title: 'Fibonacci', code: 'def fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a\n\nprint([fib(i) for i in range(10)])' },
      lists: { title: 'Lists & dicts', code: 'nums = [5, 3, 8, 1, 2]\nnums.sort()\nprint("Sorted:", nums)\n\nsquares = [x * x for x in range(1, 6)]\nprint("Squares:", squares)\n\nperson = {"name": "Alice", "age": 30}\nprint(person["name"], person["age"])' },
      oop: { title: 'Classes / OOP', code: 'class Animal:\n    def __init__(self, name):\n        self.name = name\n\n    def speak(self):\n        return f"{self.name} makes a sound"\n\nclass Dog(Animal):\n    def speak(self):\n        return f"{self.name} barks!"\n\nfor pet in [Animal("Creature"), Dog("Rex")]:\n    print(pet.speak())' },
      sieve: { title: 'Heavy: sieve to 1,000,000', code: 'def sieve(n):\n    is_prime = [True] * (n + 1)\n    is_prime[0:2] = [False, False]\n    for i in range(2, int(n ** 0.5) + 1):\n        if is_prime[i]:\n            start = i * i\n            is_prime[start:n + 1:i] = [False] * ((n - start) // i + 1)\n    return sum(is_prime)\n\nprint("primes up to 1,000,000:", sieve(1000000))' },
      numpy: { title: 'NumPy arrays', code: 'import numpy as np\n\na = np.arange(1000000, dtype=np.int64)\nprint("sum of squares:", int((a * a).sum()))\nprint("mean:", float(a.mean()))' },
      complex: { title: 'Complex: grade manager', code: 'import csv, json, io\nfrom collections import defaultdict\n\nclass Student:\n    def __init__(self, name, scores):\n        self.name = name\n        self.scores = scores\n\n    def average(self):\n        return sum(self.scores) / len(self.scores)\n\n    def grade(self):\n        a = self.average()\n        if a >= 90:\n            return "A"\n        if a >= 80:\n            return "B"\n        if a >= 70:\n            return "C"\n        if a >= 60:\n            return "D"\n        return "F"\n\ndata = """name,math,science,english\nAlice,92,88,95\nBob,75,81,69\nCarol,58,64,71\nDave,100,97,93"""\n\nstudents = []\nfor row in csv.DictReader(io.StringIO(data)):\n    scores = [int(row["math"]), int(row["science"]), int(row["english"])]\n    students.append(Student(row["name"], scores))\n\nby_grade = defaultdict(list)\nfor s in students:\n    by_grade[s.grade()].append(s.name)\n\nstudents.sort(key=lambda s: -s.average())\nfor s in students:\n    print(f"{s.name}: avg {s.average():.1f} grade {s.grade()}")\n\nreport = {"top": students[0].name, "grades": dict(by_grade)}\nprint(json.dumps(report, sort_keys=True))' },
      plot2d: { title: 'Plot: Matplotlib 2D', code: 'import matplotlib.pyplot as plt\nimport numpy as np\n\nx = np.linspace(0, 10, 200)\nplt.figure(figsize=(7, 4))\nplt.plot(x, np.sin(x), label="sin(x)")\nplt.plot(x, np.cos(x), label="cos(x)")\nplt.title("Sine and cosine")\nplt.xlabel("x")\nplt.ylabel("y")\nplt.legend()\nplt.grid(True)\nplt.show()\nprint("plot done")' },
      plot3d: { title: 'Plot: Matplotlib 3D', code: 'import matplotlib.pyplot as plt\nimport numpy as np\n\nx = np.linspace(-5, 5, 40)\ny = np.linspace(-5, 5, 40)\nX, Y = np.meshgrid(x, y)\nZ = np.sin(np.sqrt(X**2 + Y**2))\n\nfig = plt.figure(figsize=(7, 5))\nax = fig.add_subplot(111, projection="3d")\nax.plot_surface(X, Y, Z, cmap="viridis")\nax.set_title("3D ripples")\nplt.show()\nprint("3d done")' },
      tkinter: { title: 'GUI: Tkinter button box', code: 'import tkinter as tk\n\nroot = tk.Tk()\nroot.title("Counter")\n\nlabel = tk.Label(root, text="Clicks: 0")\nlabel.pack()\n\ncount = [0]\n\ndef clicked():\n    count[0] += 1\n    label.config(text=f"Clicks: {count[0]}")\n\ntk.Button(root, text="Click me", command=clicked).pack()\ntk.Button(root, text="Quit", command=root.destroy).pack()\n\nroot.mainloop()\nprint("GUI closed")' },
      libraries: { title: 'Libraries: Pillow + BeautifulSoup + YAML', code: 'from PIL import Image, ImageDraw\nfrom bs4 import BeautifulSoup\nimport yaml\n\nhtml = "<ul><li>pen</li><li>notebook</li></ul>"\nitems = [li.text for li in BeautifulSoup(html, "html.parser").select("li")]\nprint("items:", items)\n\nconfig = yaml.safe_load("shop: CODE SQUARED\\ncurrency: credits")\nprint("shop:", config["shop"])\n\nimg = Image.new("RGB", (320, 180), "white")\nd = ImageDraw.Draw(img)\nd.rectangle([20, 20, 140, 100], fill="#4c8dff")\nd.ellipse([180, 40, 300, 140], fill="#e04536")\nimg.save("pil.png")\nprint("saved pil.png")' }
    },
    c: {
      hello: { title: 'Hello & scanf', code: '#include <stdio.h>\n\nint main(void) {\n    char name[64];\n    printf("What is your name? ");\n    fflush(stdout);\n    if (scanf("%63s", name) != 1) return 1;\n    printf("Hello, %s!\\n", name);\n    return 0;\n}\n' },
      sum: { title: 'Sum & loop', code: '#include <stdio.h>\n\nint main(void) {\n    int a, b;\n    printf("Enter two numbers: ");\n    fflush(stdout);\n    if (scanf("%d %d", &a, &b) != 2) return 1;\n    printf("%d + %d = %d\\n", a, b, a + b);\n\n    int total = 0;\n    for (int i = 1; i <= 10; i++) total += i;\n    printf("Sum 1..10 = %d\\n", total);\n    return 0;\n}\n' },
      fib: { title: 'Fibonacci', code: '#include <stdio.h>\n\nint main(void) {\n    long a = 0, b = 1;\n    for (int i = 0; i < 10; i++) {\n        printf("%ld ", a);\n        long next = a + b;\n        a = b;\n        b = next;\n    }\n    printf("\\n");\n    return 0;\n}\n' },
      sieve: { title: 'Heavy: sieve to 10,000,000', code: '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\nint main(void) {\n    const int n = 10000000;\n    char *is_prime = malloc((size_t)n + 1);\n    if (!is_prime) return 1;\n    memset(is_prime, 1, (size_t)n + 1);\n    is_prime[0] = 0;\n    is_prime[1] = 0;\n    for (int i = 2; (long)i * i <= n; i++) {\n        if (is_prime[i]) {\n            for (int j = i * i; j <= n; j += i) is_prime[j] = 0;\n        }\n    }\n    int count = 0;\n    for (int i = 2; i <= n; i++) {\n        if (is_prime[i]) count++;\n    }\n    printf("primes up to %d: %d\\n", n, count);\n    free(is_prime);\n    return 0;\n}\n' },
      complex: { title: 'Complex: inventory system', code: '#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n\ntypedef struct {\n    char name[32];\n    int qty;\n    double price;\n} Product;\n\nstatic Product products[16];\nstatic int count = 0;\n\nstatic void add(const char *name, int qty, double price) {\n    Product *p = &products[count++];\n    strncpy(p->name, name, sizeof(p->name) - 1);\n    p->name[sizeof(p->name) - 1] = \'\\0\';\n    p->qty = qty;\n    p->price = price;\n}\n\nstatic Product *find(const char *name) {\n    for (int i = 0; i < count; i++) {\n        if (strcmp(products[i].name, name) == 0) return &products[i];\n    }\n    return NULL;\n}\n\nstatic int cmp_price(const void *a, const void *b) {\n    double d = ((const Product *)a)->price - ((const Product *)b)->price;\n    return (d > 0) - (d < 0);\n}\n\nint main(void) {\n    add("pen", 100, 1.50);\n    add("notebook", 40, 3.25);\n    add("eraser", 200, 0.75);\n    add("ruler", 30, 2.00);\n\n    Product *nb = find("notebook");\n    if (nb) nb->qty += 10;\n\n    qsort(products, (size_t)count, sizeof(Product), cmp_price);\n    printf("By price: ");\n    double total = 0;\n    for (int i = 0; i < count; i++) {\n        printf("%s ", products[i].name);\n        total += products[i].qty * products[i].price;\n    }\n    printf("\\nTotal value: %.2f\\n", total);\n\n    FILE *f = fopen("report.txt", "w");\n    if (f) {\n        for (int i = 0; i < count; i++) fprintf(f, "%s %d %.2f\\n", products[i].name, products[i].qty, products[i].price);\n        fclose(f);\n        printf("Saved report.txt\\n");\n    }\n    return 0;\n}\n' },
      plotppm: { title: 'Plot: PPM image file', code: '#include <stdio.h>\n\nint main(void) {\n    FILE *f = fopen("image.ppm", "wb");\n    if (!f) return 1;\n    int w = 320, h = 240;\n    fprintf(f, "P6\\n%d %d\\n255\\n", w, h);\n    for (int y = 0; y < h; y++) {\n        for (int x = 0; x < w; x++) {\n            unsigned char rgb[3];\n            rgb[0] = (unsigned char)(x * 255 / w);\n            rgb[1] = (unsigned char)(y * 255 / h);\n            rgb[2] = 128;\n            fwrite(rgb, 1, 3, f);\n        }\n    }\n    fclose(f);\n    printf("Wrote image.ppm (see Visual output)\\n");\n    return 0;\n}\n' }
    },
    cpp: {
      hello: { title: 'Hello & cin', code: '#include <iostream>\n#include <string>\n\nint main() {\n    std::string name;\n    std::cout << "What is your name? ";\n    std::cin >> name;\n    std::cout << "Hello, " << name << "!\\n";\n\n    int x;\n    std::cout << "Enter a number: ";\n    std::cin >> x;\n    std::cout << x << " squared is " << x * x << "\\n";\n    return 0;\n}\n' },
      vector: { title: 'Vector & sort', code: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    vector<int> nums = {5, 3, 8, 1, 2};\n    sort(nums.begin(), nums.end());\n    for (int n : nums) cout << n << \' \';\n    cout << "\\n";\n    return 0;\n}\n' },
      fib: { title: 'Fibonacci (recursion)', code: '#include <iostream>\nusing namespace std;\n\nlong fib(long n) {\n    return n < 2 ? n : fib(n - 1) + fib(n - 2);\n}\n\nint main() {\n    for (long i = 0; i < 10; i++) cout << fib(i) << \' \';\n    cout << "\\n";\n    return 0;\n}\n' },
      oop: { title: 'Classes / OOP', code: '#include <iostream>\n#include <string>\n#include <utility>\nusing namespace std;\n\nstruct Animal {\n    string name;\n    explicit Animal(string n) : name(std::move(n)) {}\n    virtual ~Animal() = default;\n    virtual void speak() const { cout << name << " makes a sound\\n"; }\n};\n\nstruct Dog : Animal {\n    explicit Dog(string n) : Animal(std::move(n)) {}\n    void speak() const override { cout << name << " barks!\\n"; }\n};\n\nint main() {\n    Animal a("Creature");\n    Dog d("Rex");\n    a.speak();\n    d.speak();\n    return 0;\n}\n' },
      sieve: { title: 'Heavy: sieve to 10,000,000', code: '#include <iostream>\n#include <vector>\nusing namespace std;\n\nint main() {\n    const int n = 10000000;\n    vector<char> is_prime((size_t)n + 1, 1);\n    is_prime[0] = 0;\n    is_prime[1] = 0;\n    for (int i = 2; (long long)i * i <= n; i++) {\n        if (is_prime[(size_t)i]) {\n            for (int j = i * i; j <= n; j += i) is_prime[(size_t)j] = 0;\n        }\n    }\n    long count = 0;\n    for (int i = 2; i <= n; i++) {\n        if (is_prime[(size_t)i]) count++;\n    }\n    cout << "primes up to " << n << ": " << count << "\\n";\n    return 0;\n}\n' },
      complex: { title: 'Complex: library system', code: '#include <iostream>\n#include <vector>\n#include <string>\n#include <map>\n#include <algorithm>\n#include <fstream>\n#include <stdexcept>\nusing namespace std;\n\nclass Book {\npublic:\n    string title;\n    string author;\n    int year;\n    bool available;\n    Book(string t, string a, int y) : title(t), author(a), year(y), available(true) {}\n    virtual ~Book() = default;\n    virtual string describe() const {\n        return title + " by " + author + " (" + to_string(year) + ")";\n    }\n};\n\nclass EBook : public Book {\npublic:\n    double mb;\n    EBook(string t, string a, int y, double m) : Book(t, a, y), mb(m) {}\n    string describe() const override {\n        return Book::describe() + " [ebook " + to_string((int)mb) + " MB]";\n    }\n};\n\nclass Library {\n    vector<Book *> books;\n    map<string, int> loans;\npublic:\n    void add(Book *b) { books.push_back(b); }\n    bool checkout(const string &title) {\n        for (Book *b : books) {\n            if (b->title == title && b->available) {\n                b->available = false;\n                loans[title]++;\n                cout << "Checked out: " << title << "\\n";\n                return true;\n            }\n        }\n        return false;\n    }\n    void printByYear() {\n        vector<Book *> sorted = books;\n        sort(sorted.begin(), sorted.end(), [](Book *a, Book *b) { return a->year < b->year; });\n        for (Book *b : sorted) cout << b->describe() << "\\n";\n    }\n    int saveCatalog(const string &path) {\n        ofstream out(path);\n        int lines = 0;\n        for (Book *b : books) { out << b->describe() << "\\n"; lines++; }\n        return lines;\n    }\n    ~Library() { for (Book *b : books) delete b; }\n};\n\nint main() {\n    Library lib;\n    lib.add(new Book("Dune", "Frank Herbert", 1965));\n    lib.add(new EBook("Clean Code", "Robert Martin", 2008, 12.5));\n    lib.add(new Book("The Hobbit", "J.R.R. Tolkien", 1937));\n\n    lib.checkout("Dune");\n    if (!lib.checkout("Dune")) {\n        cout << "Error: not available: Dune\\n";\n    }\n\n    lib.printByYear();\n    int lines = lib.saveCatalog("catalog.txt");\n    cout << "Catalog lines: " << lines << "\\n";\n    return 0;\n}\n' },
      plotsvg: { title: 'Plot: SVG bar chart file', code: '#include <iostream>\n#include <fstream>\n#include <vector>\n#include <string>\nusing namespace std;\n\nint main() {\n    ofstream f("chart.svg");\n    f << "<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'640\' height=\'360\' viewBox=\'0 0 640 360\'>";\n    f << "<rect width=\'640\' height=\'360\' fill=\'white\'/>";\n    vector<int> data = {42, 78, 35, 90, 61, 55};\n    for (size_t i = 0; i < data.size(); i++) {\n        int h = data[i] * 3;\n        f << "<rect x=\'" << 40 + (int)i * 95 << "\' y=\'" << 320 - h << "\' width=\'60\' height=\'" << h << "\' fill=\'#4c8dff\'/>";\n        f << "<text x=\'" << 55 + (int)i * 95 << "\' y=\'345\' font-family=\'sans-serif\' font-size=\'16\'>" << data[i] << "</text>";\n    }\n    f << "</svg>";\n    cout << "Wrote chart.svg (see Visual output)\\n";\n    return 0;\n}\n' }
    },
    java: {
      hello: { title: 'Hello & Scanner', code: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner in = new Scanner(System.in);\n        System.out.print("What is your name? ");\n        String name = in.nextLine();\n        System.out.println("Hello, " + name + "!");\n\n        System.out.print("Enter a number: ");\n        int x = in.nextInt();\n        System.out.println(x + " squared is " + (x * x));\n    }\n}\n' },
      fib: { title: 'Fibonacci', code: 'public class Main {\n    public static void main(String[] args) {\n        long a = 0, b = 1;\n        for (int i = 0; i < 10; i++) {\n            System.out.print(a + " ");\n            long next = a + b;\n            a = b;\n            b = next;\n        }\n        System.out.println();\n    }\n}\n' },
      list: { title: 'ArrayList & sort', code: 'import java.util.ArrayList;\nimport java.util.Collections;\n\npublic class Main {\n    public static void main(String[] args) {\n        ArrayList<Integer> nums = new ArrayList<>();\n        nums.add(5); nums.add(3); nums.add(8); nums.add(1); nums.add(2);\n        Collections.sort(nums);\n        System.out.println("Sorted: " + nums);\n        System.out.println("Size: " + nums.size());\n    }\n}\n' },
      sieve: { title: 'Heavy: sieve to 10,000,000', code: 'public class Main {\n    public static void main(String[] args) {\n        int n = 10000000;\n        boolean[] isPrime = new boolean[n + 1];\n        for (int i = 2; i <= n; i++) isPrime[i] = true;\n        for (int i = 2; (long) i * i <= n; i++) {\n            if (isPrime[i]) {\n                for (int j = i * i; j <= n; j += i) isPrime[j] = false;\n            }\n        }\n        int count = 0;\n        for (int i = 2; i <= n; i++) {\n            if (isPrime[i]) count++;\n        }\n        System.out.println("primes up to " + n + ": " + count);\n    }\n}\n' },
      complex: { title: 'Complex: bank accounts', code: 'import java.util.ArrayList;\nimport java.util.Collections;\nimport java.util.Comparator;\nimport java.util.HashMap;\n\nclass Account {\n    private final String owner;\n    private double balance;\n\n    Account(String owner, double balance) {\n        this.owner = owner;\n        this.balance = balance;\n    }\n\n    void deposit(double amount) {\n        if (amount <= 0) throw new IllegalArgumentException("amount must be positive");\n        balance += amount;\n    }\n\n    boolean withdraw(double amount) {\n        if (amount > balance) return false;\n        balance -= amount;\n        return true;\n    }\n\n    String owner() { return owner; }\n    double balance() { return balance; }\n}\n\npublic class Main {\n    public static void main(String[] args) {\n        ArrayList<Account> accounts = new ArrayList<>();\n        accounts.add(new Account("Alice", 5000));\n        accounts.add(new Account("Bob", 2500));\n\n        HashMap<String, Account> byName = new HashMap<>();\n        for (Account a : accounts) byName.put(a.owner(), a);\n\n        byName.get("Alice").deposit(1500);\n        boolean ok = byName.get("Bob").withdraw(3000);\n        System.out.println("Bob overdraft allowed: " + ok);\n\n        Collections.sort(accounts, new Comparator<Account>() {\n            public int compare(Account x, Account y) {\n                return Double.compare(y.balance(), x.balance());\n            }\n        });\n\n        double total = 0;\n        for (Account a : accounts) {\n            System.out.printf("%s: %.2f%n", a.owner(), a.balance());\n            total += a.balance();\n        }\n\n        try {\n            byName.get("Bob").deposit(-10);\n        } catch (IllegalArgumentException e) {\n            System.out.println("Error: " + e.getMessage());\n        }\n        System.out.printf("Total balance: %.2f%n", total);\n    }\n}\n' },
      plotsvg: { title: 'Plot: SVG sine graph', code: 'public class Main {\n    public static void main(String[] args) {\n        StringBuilder s = new StringBuilder();\n        s.append("[[SVG]]");\n        s.append("<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'640\' height=\'300\' viewBox=\'0 0 640 300\'>");\n        s.append("<rect width=\'640\' height=\'300\' fill=\'white\'/>");\n        s.append("<polyline fill=\'none\' stroke=\'#e04536\' stroke-width=\'3\' points=\'");\n        for (int i = 0; i <= 100; i++) {\n            double x = i * 6.0;\n            double y = 150 - 100 * Math.sin(i / 100.0 * 6.283);\n            s.append(String.format("%.0f,%.0f ", x, y));\n        }\n        s.append("\'/>");\n        s.append("<text x=\'20\' y=\'30\' font-family=\'sans-serif\' font-size=\'20\'>Java sine plot</text>");\n        s.append("</svg>[[/SVG]]");\n        System.out.println(s.toString());\n    }\n}\n' },
      packages: { title: 'Packages: math, time, files, streams', code: 'import java.math.BigInteger;\nimport java.nio.file.Files;\nimport java.nio.file.Path;\nimport java.time.LocalDate;\nimport java.util.stream.IntStream;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        BigInteger f = BigInteger.ONE;\n        for (int i = 2; i <= 20; i++) f = f.multiply(BigInteger.valueOf(i));\n        System.out.println("20! = " + f);\n\n        LocalDate tomorrow = LocalDate.of(2024, 1, 31).plusDays(1);\n        System.out.println("tomorrow: " + tomorrow);\n\n        Path p = Path.of("note.txt");\n        Files.writeString(p, "hello java packages");\n        System.out.println("file: " + Files.readString(p));\n\n        int evenSum = IntStream.rangeClosed(1, 100).filter(n -> n % 2 == 0).sum();\n        System.out.println("even sum: " + evenSum);\n    }\n}\n' },
      guicounter: { title: 'GUI: Counter window', code: 'import javax.swing.*;\nimport java.awt.*;\n\npublic class Main extends JFrame {\n    private int clicks = 0;\n    private final JLabel label = new JLabel("Clicks: 0");\n\n    public Main() {\n        super("Counter");\n        setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);\n        setSize(300, 180);\n\n        JButton button = new JButton("Click me");\n        button.addActionListener(e -> {\n            clicks++;\n            label.setText("Clicks: " + clicks);\n        });\n\n        JButton quit = new JButton("Quit");\n        quit.addActionListener(e -> dispose());\n\n        add(label, BorderLayout.NORTH);\n        add(button, BorderLayout.CENTER);\n        add(quit, BorderLayout.SOUTH);\n        setVisible(true);\n        System.out.println("GUI closed");\n    }\n\n    public static void main(String[] args) {\n        new Main();\n    }\n}\n' },
      guigreeter: { title: 'GUI: Greeter form', code: 'import javax.swing.*;\nimport java.awt.*;\n\npublic class Main extends JFrame {\n    private final JTextField field = new JTextField(16);\n    private final JLabel label = new JLabel("(empty)");\n\n    public Main() {\n        super("Greeter");\n        setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);\n\n        JButton show = new JButton("Show");\n        show.addActionListener(e -> label.setText("Hello " + field.getText()));\n\n        JPanel panel = new JPanel();\n        panel.setBackground(new Color(255, 240, 200));\n        panel.add(field);\n        panel.add(show);\n\n        add(panel, BorderLayout.NORTH);\n        add(label, BorderLayout.CENTER);\n        setVisible(true);\n        System.out.println("GUI closed");\n    }\n\n    public static void main(String[] args) {\n        new Main();\n    }\n}\n' }
    },
    csharp: {
      hello: { title: 'Hello & input', code: 'using System;\n\nclass Program {\n    static void Main() {\n        Console.Write("What is your name? ");\n        string name = Console.ReadLine();\n        Console.WriteLine("Hello, " + name + "!");\n\n        Console.Write("Enter a number: ");\n        int x = int.Parse(Console.ReadLine());\n        Console.WriteLine(x + " squared is " + (x * x));\n    }\n}\n' },
      fib: { title: 'Fibonacci', code: 'using System;\n\nclass Program {\n    static void Main() {\n        long a = 0, b = 1;\n        for (int i = 0; i < 10; i++) {\n            Console.Write(a + " ");\n            long next = a + b;\n            a = b;\n            b = next;\n        }\n        Console.WriteLine();\n    }\n}\n' },
      list: { title: 'List & LINQ-style', code: 'using System;\nusing System.Collections.Generic;\nusing System.Linq;\n\nclass Program {\n    static void Main() {\n        List<int> nums = new List<int> { 5, 3, 8, 1, 2 };\n        nums.Sort();\n        Console.WriteLine("Sorted: " + string.Join(", ", nums));\n        Console.WriteLine("Sum: " + nums.Sum());\n        Console.WriteLine("Max: " + nums.Max());\n    }\n}\n' },
      oop: { title: 'Classes / OOP', code: 'using System;\n\nclass Animal {\n    public string Name;\n    public Animal(string name) { Name = name; }\n    public virtual string Speak() { return Name + " makes a sound"; }\n}\n\nclass Dog : Animal {\n    public Dog(string name) : base(name) { }\n    public override string Speak() { return Name + " barks!"; }\n}\n\nclass Program {\n    static void Main() {\n        Animal a = new Animal("Creature");\n        Dog d = new Dog("Rex");\n        Console.WriteLine(a.Speak());\n        Console.WriteLine(d.Speak());\n    }\n}\n' },
      gui: { title: 'GUI: Counter window', code: 'using System;\nusing System.Windows.Forms;\n\nclass CounterForm : Form {\n    Label label;\n    Button button;\n    int count = 0;\n\n    public CounterForm() {\n        Text = "Counter";\n        label = new Label();\n        label.Text = "Clicks: 0";\n        button = new Button();\n        button.Text = "Click me";\n        button.Click += (s, e) => {\n            count = count + 1;\n            label.Text = "Clicks: " + count;\n        };\n        Controls.Add(label);\n        Controls.Add(button);\n    }\n}\n\nclass Program {\n    static void Main() {\n        Application.Run(new CounterForm());\n    }\n}\n' }
    },
    node: {
      hello: { title: 'Hello & input', code: "const readline = require('readline');\n\nasync function main() {\n  const name = await input('What is your name? ');\n  console.log(`Hello, ${name}!`);\n\n  const n = Number(await input('Enter a number: '));\n  console.log(`${n} squared is ${n * n}`);\n}\n\nmain();\n" },
      serverless: { title: 'Values & loops', code: "const nums = [5, 3, 8, 1, 2];\nconsole.log('sorted:', [...nums].sort((a,b)=>a-b));\nconsole.log('sum:', nums.reduce((a,b)=>a+b, 0));\n\nfor (let i = 1; i <= 5; i++) {\n  console.log('i =', i);\n}\n" },
      async: { title: 'Async/await', code: "async function greet(name) {\n  await new Promise(r => setTimeout(r, 200));\n  return `Hello, ${name}!`;\n}\n\nasync function main() {\n  console.log(await greet('Node.js'));\n  console.log('done');\n}\n\nmain();\n" },
      json: { title: 'JSON & objects', code: "const data = { name: 'CODE SQUARED', langs: ['JTS GO','Python','C','C++','Java','C#','Node.js','React'] };\nconsole.log(JSON.stringify(data, null, 2));\nconsole.log('count:', data.langs.length);\n" }
    },
    react: {
      hello: { title: 'Hello React', code: "function App() {\n  const [name, setName] = React.useState('world');\n  return (\n    <div style={{fontFamily:'sans-serif', padding:20}}>\n      <h1>Hello, {name}!</h1>\n      <input value={name} onChange={e => setName(e.target.value)} placeholder=\"Type a name\" />\n      <p>Edit the code and press Run.</p>\n    </div>\n  );\n}\n\nrender(<App />);\n" },
      counter: { title: 'Counter', code: "function App() {\n  const [count, setCount] = React.useState(0);\n  return (\n    <div style={{fontFamily:'sans-serif', padding:20}}>\n      <h2>Count: {count}</h2>\n      <button onClick={() => setCount(count + 1)}>Click me</button>\n      <button onClick={() => setCount(0)} style={{marginLeft:8}}>Reset</button>\n    </div>\n  );\n}\n\nrender(<App />);\n" },
      list: { title: 'Todo list', code: "function App() {\n  const [items, setItems] = React.useState(['Learn React', 'Build something']);\n  const [text, setText] = React.useState('');\n  function add() {\n    const v = text.trim();\n    if (!v) return;\n    setItems([...items, v]);\n    setText('');\n  }\n  return (\n    <div style={{fontFamily:'sans-serif', padding:20}}>\n      <h2>Todo</h2>\n      <input value={text} onChange={e=>setText(e.target.value)} placeholder=\"New item\" />\n      <button onClick={add} style={{marginLeft:8}}>Add</button>\n      <ul>{items.map((it,i)=><li key={i}>{it}</li>)}</ul>\n    </div>\n  );\n}\n\nrender(<App />);\n" }
    }
  };

  var LANGS = {
    jts: {
      file: 'main.jts', ext: 'jts', label: 'JTS GO', runtime: 'JTS GO',
      note: 'Interactive terminal: ask() waits for your line. Built-in runtime, no download.'
    },
    python: {
      file: 'main.py', ext: 'py', label: 'Python', runtime: 'Pyodide',
      note: 'Interactive terminal input. First run downloads about 10 MB. NumPy/Pandas load on demand.'
    },
    c: {
      file: 'main.c', ext: 'c', label: 'C', runtime: 'Clang 22',
      note: 'Interactive terminal input (call fflush(stdout) after prompts). First run downloads about 29 MB, shared with C++.'
    },
    cpp: {
      file: 'main.cpp', ext: 'cpp', label: 'C++', runtime: 'Clang 22',
      note: 'Interactive terminal input. Clang 22, C++23 (gnu++23). Shares the one-time 29 MB download with C.'
    },
    java: {
      file: 'Main.java', ext: 'java', label: 'Java', runtime: 'javac + TeaVM',
      note: 'Interactive terminal input. First run downloads about 8 MB.'
    },
    csharp: {
      file: 'Program.cs', ext: 'cs', label: 'C#', runtime: 'C# (built-in)',
      note: 'Interactive terminal input. Built-in C# subset interpreter (Console/loops/classes) — no download.'
    },
    node: {
      file: 'main.js', ext: 'js', label: 'Node.js', runtime: 'JavaScript',
      note: 'Runs JavaScript with a Node-style console/input shim. Built-in, no download.'
    },
    react: {
      file: 'App.jsx', ext: 'jsx', label: 'React', runtime: 'React + Babel',
      note: 'JSX is compiled with Babel and rendered in Visual output. First run downloads React/Babel from CDN.'
    },
    go: {
      file: 'main.go', ext: 'go', label: 'Go', runtime: 'Go in the browser',
      note: 'Go compiler in the browser. First run downloads about 29 MB stdlib and compiler. Interactive input supported.'
    },
    rust: {
      file: 'main.rs', ext: 'rs', label: 'Rust', runtime: 'Rust in the browser',
      note: 'Rust compiler in the browser. First run downloads about 74 MB (cached). A benign target-feature warning may appear on first compile.'
    },
    typescript: {
      file: 'main.ts', ext: 'ts', label: 'TypeScript', runtime: 'TypeScript in the browser',
      note: 'TypeScript compiler and JavaScript runtime in the browser. First run downloads about 7 MB.'
    },
    php: {
      file: 'index.php', ext: 'php', label: 'PHP', runtime: 'PHP 8.4 in the browser',
      note: 'Real PHP 8.4 compiled to WebAssembly. First run downloads ~13 MB Wasm. Interactive input via fgets(STDIN) supported.'
    },
    kotlin: {
      file: 'Main.kt', ext: 'kt', label: 'Kotlin', runtime: 'Kotlin K2 (Wasm)',
      note: 'Real Kotlin K2 compiler as WebAssembly. ~75 MB download (cached). Note: Kotlin/Wasm stdlib does not support stdin (readlnOrNull throws); use programs without input.'
    },
    r: {
      file: 'main.R', ext: 'R', label: 'R', runtime: 'R in the browser',
      note: 'R runs in the browser. First run downloads about 12 MB. Needs Chrome or Edge 137+. readline() is supported; plots render as images.'
    },
    scala: {
      file: 'Main.scala', ext: 'scala', label: 'Scala', runtime: 'Scala 3 (Wasm)',
      note: 'Real Scala 3 compiler compiled to WebAssembly, linked with Scala.js and run in the browser. First run downloads ~62 MB (cached). Needs Chrome/Edge 137+ (Wasm GC + JSPI). StdIn.readLine is interactive.'
    },
    sql: {
      file: 'main.sql', ext: 'sql', label: 'SQL', runtime: 'SQLite (sql.js)',
      note: 'Real SQLite in the browser (sql.js). Runs standard SQL; no server needed.'
    },
    oracle: {
      file: 'main.sql', ext: 'sql', label: 'Oracle DB', runtime: 'SQLite + Oracle dialect (translation)',
      note: 'NOT real Oracle Database. Oracle SQL is translated to SQLite and run locally; unsupported Oracle features are reported. Use for learning Oracle-compatible syntax only.'
    },
    angular: {
      file: 'app.js', ext: 'js', label: 'AngularJS', runtime: 'AngularJS 1.8.3',
      note: 'Real AngularJS 1.8.3 loaded from jsDelivr into a sandboxed iframe. Renders in Visual output; console forwarded to terminal.'
    },
    pypy: {
      file: 'main.py', ext: 'py', label: 'PyPy3', runtime: 'Python-compatible',
      note: 'A PyPy3 browser build is not available yet, so this tab runs a compatible Python runtime and is labeled accordingly.'
    }
  };

  /* ---------------- DOM ---------------- */
  var editor = document.getElementById('editor');
  var termInputRowEl = document.getElementById('termInputRow');
  var termInputEl = document.getElementById('termInput');
  var termEofBtnEl = document.getElementById('termEofBtn');
  var stopBtnEl = document.getElementById('stopBtn');
  var packageSelectEl = document.getElementById('packageSelect');
  var pythonPkgInputEl = document.getElementById('pythonPkgInput');
  var output = document.getElementById('output');
  var statusEl = document.getElementById('status');
  var runBtn = document.getElementById('runBtn');
  var exampleSelect = document.getElementById('exampleSelect');
  var fileNameEl = document.getElementById('fileName');
  var langNoteEl = document.getElementById('langNote');
  var runtimeBadgeEl = document.getElementById('runtimeBadge');
  var langNoticeEl = document.getElementById('langNotice');
  var highlightEl = document.getElementById('highlight');
  var highlightCodeEl = document.getElementById('highlightCode');
  var gutterInnerEl = document.getElementById('gutterInner');
  var editorMetaEl = document.getElementById('editorMeta');
  var progressFillEl = document.getElementById('progressFill');
  var toastEl = document.getElementById('toast');
  var runLabelEl = document.getElementById('runLabel');
  var visualPaneEl = document.getElementById('visualPane');
  var visualListEl = document.getElementById('visualList');

  /* Default language is JTS GO. A crawlable /editor/<lang>/ page selects its
     language from the path; ?lang= still works for in-app links. Missing or
     unsupported values fall back to JTS GO with a visible notice. */
  var currentLang = 'jts';
  var langNoticeText = '';
  try {
    var _qLang = new URLSearchParams(location.search).get('lang');
    var _pathMatch = location.pathname.match(/^\/editor\/([a-z0-9_-]+)\/(?:index\.html)?$/i);
    var _pathLang = _pathMatch ? _pathMatch[1] : '';
    var _rawLang = String(_qLang == null ? _pathLang : _qLang).trim();
    var _normLang = _rawLang.toLowerCase();
    if (!_rawLang) {
      langNoticeText = 'No language selected; showing JTS GO, the default language.';
    } else if (Object.prototype.hasOwnProperty.call(LANGS, _normLang)) {
      currentLang = _normLang;
    } else {
      langNoticeText = 'Language "' + _rawLang.slice(0, 40) + '" is not supported; showing JTS GO instead.';
    }
  } catch (_) {}
  var saved = {}; // lang -> {code, example}
  var running = false;

  /* Terminal line input: resolves when the user submits a line (Enter),
     or with null on EOF (Send EOF button / Ctrl+Enter / Ctrl+D).
     Submitted lines are echoed into the terminal like a real TTY. */
  var termResolve = null;
  var termEcho = true; // JTS GO echoes the line itself inside ask()
  function waitForTerminalLine(actionLabel) {
    return new Promise(function (resolve) {
      termResolve = resolve;
      termEofBtnEl.textContent = actionLabel || 'Send EOF';
      termInputRowEl.hidden = false;
      termInputEl.value = '';
      termInputEl.focus();
    });
  }
  function resolveTermLine(v) {
    if (!termResolve) return;
    var r = termResolve;
    termResolve = null;
    termInputRowEl.hidden = true;
    termInputEl.value = '';
    if (v !== null && v !== undefined && termEcho) appendOutput(String(v) + '\n');
    r(v);
  }
  function isTermWaiting() { return !!termResolve; }

  function setStatus(text, cls) { statusEl.textContent = text; statusEl.className = 'status ' + (cls || ''); }
  function appendOutput(text) {
    output.textContent += text;
    output.classList.remove('is-empty');
    processSvgMarkers();
    output.scrollTop = output.scrollHeight;
  }
  function clearOutput() { output.textContent = ''; output.classList.add('is-empty'); }
  function ensureNewline() { if (output.textContent && output.textContent.slice(-1) !== '\n') appendOutput('\n'); }

  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
  }

  // Progress bar: null = indeterminate, 0..1 = determinate, -1 = hide.
  function setProgress(p) {
    if (p === null || p === undefined) {
      progressFillEl.classList.add('show', 'indeterminate');
      progressFillEl.style.width = '';
    } else if (p < 0) {
      progressFillEl.classList.remove('show', 'indeterminate');
      progressFillEl.style.width = '0';
    } else {
      progressFillEl.classList.remove('indeterminate');
      progressFillEl.classList.add('show');
      progressFillEl.style.width = Math.round(p * 100) + '%';
    }
  }

  /* Runtime badge: reflects real load state per language. */
  var runtimeState = { jts: 'ready', python: 'idle', c: 'idle', cpp: 'idle', java: 'idle', csharp: 'ready', node: 'ready', react: 'idle', go: 'idle', rust: 'idle', typescript: 'idle', php: 'idle', kotlin: 'idle', r: 'idle', scala: 'idle', sql: 'idle', oracle: 'idle', angular: 'idle', pypy: 'idle' };
  function paintRuntimeBadge() {
    var st = runtimeState[currentLang];
    var name = LANGS[currentLang].runtime;
    runtimeBadgeEl.className = 'runtime-badge' + (st === 'ready' ? ' ready' : st === 'loading' ? ' loading' : '');
    var builtinLabel = currentLang === 'jts' ? 'JTS GO (built-in)' : currentLang === 'csharp' ? 'C# (built-in)' : 'JavaScript (built-in)';
    runtimeBadgeEl.textContent =
      (currentLang === 'jts' || currentLang === 'csharp' || currentLang === 'node') ? builtinLabel :
      st === 'ready' ? name + ' ready' :
      st === 'loading' ? name + ' loading…' :
      st === 'error' ? name + ' failed to load' :
      name + ' loads on first run';
  }
  function setRuntimeState(lang, st) {
    runtimeState[lang] = st;
    if (lang === currentLang) paintRuntimeBadge();
  }

  /* ---------------- syntax highlighting + editor chrome ---------------- */
  function setOf(words) {
    var o = {};
    words.split(/\s+/).forEach(function (w) { if (w) o[w] = true; });
    return o;
  }
  var TOKEN_SETS = {
    jts: {
      kw: setOf('func end class extends new return if elif else for of to while try catch finally throw and or not in true false'),
      bi: setOf('say ask str len type range tensor sigmoid relu mse print'),
      ty: setOf('')
    },
    python: {
      kw: setOf('def return if elif else for while in import from as class try except finally raise with lambda pass break continue and or not is None True False global yield assert del'),
      bi: setOf('print len str int float bool list dict set tuple range type input enumerate zip sum min max abs sorted reversed open'),
      ty: setOf('')
    },
    c: {
      kw: setOf('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Bool _Atomic'),
      bi: setOf('printf scanf puts putchar fprintf sprintf snprintf malloc calloc realloc free strlen strcpy strcmp strcat memcpy memset exit abs'),
      ty: setOf('size_t NULL FILE')
    },
    cpp: {
      kw: setOf('auto bool break case catch char class const consteval constexpr continue default delete do double else enum explicit export extern false float for friend goto if inline int long mutable namespace new noexcept nullptr operator private protected public register reinterpret_cast return short signed sizeof static static_cast struct switch template this throw true try typedef typeid typename union unsigned using virtual void volatile while override final concept requires co_await co_return co_yield'),
      bi: setOf('cout cin cerr endl printf scanf puts malloc free exit'),
      ty: setOf('std string vector size_t NULL FILE move')
    },
    java: {
      kw: setOf('abstract assert boolean break case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record sealed permits'),
      bi: setOf('out err in println'),
      ty: setOf('String System Scanner ArrayList Collections Math Object Integer Long Boolean Double Float List Map Set HashMap Character Byte Short')
    },
    csharp: {
      kw: setOf('abstract as base bool break byte case catch char checked class const continue decimal default delegate do double else enum event explicit extern false finally fixed float for foreach goto if implicit in int interface internal is lock long namespace new null object operator out override params private protected public readonly ref return sbyte sealed short sizeof stackalloc static string struct switch this throw true try typeof uint ulong unchecked unsafe ushort using virtual void volatile while var async await record'),
      bi: setOf('WriteLine Write ReadLine Parse ToString Join Format'),
      ty: setOf('Console String Int32 Int64 Boolean Double Float List Dictionary IEnumerable Task Math Array DateTime Exception Program')
    },
    node: {
      kw: setOf('async await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null return static super switch this throw true try typeof var void while with yield of'),
      bi: setOf('console log error warn info require process setTimeout setInterval clearTimeout clearInterval Promise JSON Math Number String Boolean Array Object parseInt parseFloat input'),
      ty: setOf('Buffer Map Set Date Error')
    },
    react: {
      kw: setOf('async await break case catch class const continue debugger default delete do else export extends false finally for function if import in instanceof let new null return static super switch this throw true try typeof var void while with yield of'),
      bi: setOf('console log useState useEffect useRef useMemo useCallback render React createElement setTimeout Promise JSON Math'),
      ty: setOf('Array Object Map Set Date')
    },
    go: {
      kw: setOf('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var'),
      bi: setOf('print println printf len cap make new append copy close delete complex imag real recover panic'),
      ty: setOf('bool string int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128 byte rune error nil true false')
    },
    rust: {
      kw: setOf('as break const continue crate else enum extern false fn for if impl in let loop match mod mut pub ref return self static struct super trait true type unsafe use while where async await dyn move'),
      bi: setOf('print println vec string to_string clone format assert panic unwrap expect read_line stdin stdout flush sort push pop len'),
      ty: setOf('i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Self')
    },
    typescript: {
      kw: setOf('abstract as async await break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof is let new null of private protected public readonly return static super switch this throw true try typeof var void while with yield'),
      bi: setOf('console log error warn info require process setTimeout setInterval clearTimeout clearInterval Promise JSON Math Number String Boolean Array Object parseInt parseFloat document window localStorage fetch'),
      ty: setOf('string number boolean any void null undefined never object Array Map Set Date Symbol Function Promise RegExp Error')
    },
    php: {
      kw: setOf('abstract and array as break case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile extends final finally fn for foreach function global goto if implements interface instanceof isset list namespace new or private protected public require return static switch throw trait try use var while xor yield'),
      bi: setOf('echo print print_r var_dump strlen strpos substr str_replace explode implode array_push array_pop count sort rsort in_array array_keys array_values fclose fopen fgets file_get_contents file_put_contents json_encode json_decode date time microtime md5 sha1 session_start cookie setcookie header define defined'),
      ty: setOf('string int float bool array object null resource callable mixed iterable STDIN STDOUT STDERR')
    },
    kotlin: {
      kw: setOf('abstract actual annotation as break class companion const constructor crossinline continue data delegate dynamic else enum expect external field false final finally for fun get if import in infix inline inner interface internal is lateinit noalias none null of open operator out override package private protected public reified return sealed set super suspend this throw true try typealias typeof val var vararg when where while yield'),
      bi: setOf('println print readLine readln listOf mutableListOf mapOf hashMapOf setOf arrayOf int long double float boolean string char Array List Map Set'),
      ty: setOf('Int Long Double Float Boolean String Char Byte Short Array List Map Set MutableList MutableMap Nothing Unit Any')
    },
    r: {
      kw: setOf('break else false for function if in next NULL repeat return TRUE while'),
      bi: setOf('c print cat paste seq mean sum sd var sort order unique length ncol nrow head tail str summary lm glm plot hist boxplot barplot data.frame matrix list cbind rbind subset transform merge read.csv write.csv source library require'),
      ty: setOf('numeric integer complex character logical factor data.frame matrix list function NULL NA Inf NaN')
    },
    scala: {
      kw: setOf('abstract case catch class def do else extends false final finally for forSome if implicit import match new null object override package private protected return sealed super this throw trait true try type val var while with yield'),
      bi: setOf('print println List Map Set Array Option Some None Either Left Right Seq Tuple Range'),
      ty: setOf('Int Long Double Float Boolean String Char Byte Short Any Nothing Unit Null')
    },
    sql: {
      kw: setOf('select insert update delete create drop alter table index view from where and or not in is null like between group by order having limit offset join inner left right outer union all as on set into values distinct count sum avg min max exists case when then else end begin commit rollback grant revoke'),
      bi: setOf('null true false current_date current_timestamp now concat length upper lower trim substr round abs coalesce nvl decode'),
      ty: setOf('integer int bigint smallint real double precision decimal numeric char varchar text boolean date timestamp')
    },
    angular: {
      kw: setOf('angular module controller service factory directive filter run config value constant provider inject scope'),
      bi: setOf('ng-app ng-controller ng-model ng-bind ng-bind-html ng-repeat ng-if ng-show ng-hide ng-class ng-style ng-click ng-change ng-submit ng-init'),
      ty: setOf('$scope $rootScope $http $timeout $interval $location $window $document $filter $q $resource $parse $compile $injector')
    }
  };

  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlightSource(code, lang) {
    var sets = TOKEN_SETS[lang] || TOKEN_SETS.jts;
    var commentRe = (lang === 'python' || lang === 'jts' || lang === 'pypy')
      ? /#[^\n]*/y
      : (lang === 'sql' || lang === 'oracle' ? /(--[^\n]*|\/\*[\s\S]*?\*\/)/y : /(?:\/\/[^\n]*|\/\*[\s\S]*?\*\/)/y);
    var preRe = (lang === 'c' || lang === 'cpp') ? /^[ \t]*#[^\n]*/my : null;
    var strRe = /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`/y;
    var numRe = /(?:0[xX][0-9a-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?[fFlL]?)/y;
    var wordRe = /[A-Za-z_$][\w$]*/y;
    var out = '', i = 0;
    function span(cls, txt) { return '<span class="' + cls + '">' + escapeHtml(txt) + '</span>'; }
    while (i < code.length) {
      var m = null, cls = '';
      if (preRe) { preRe.lastIndex = i; m = preRe.exec(code); cls = 'tok-pre'; }
      if (!m) { commentRe.lastIndex = i; m = commentRe.exec(code); cls = 'tok-com'; }
      if (!m) { strRe.lastIndex = i; m = strRe.exec(code); cls = 'tok-str'; }
      if (!m) { numRe.lastIndex = i; m = numRe.exec(code); cls = 'tok-num'; }
      if (m) { out += span(cls, m[0]); i += m[0].length; continue; }
      wordRe.lastIndex = i; m = wordRe.exec(code);
      if (m) {
        var w = m[0];
        var c2 = sets.kw[w] ? 'tok-kw' : sets.ty[w] ? 'tok-type' : sets.bi[w] ? 'tok-builtin' : '';
        out += c2 ? span(c2, w) : escapeHtml(w);
        i += w.length;
        continue;
      }
      out += escapeHtml(code[i]);
      i++;
    }
    return out;
  }

  var lastLineCount = -1;
  function syncEditorScroll() {
    highlightEl.scrollTop = editor.scrollTop;
    highlightEl.scrollLeft = editor.scrollLeft;
    gutterInnerEl.style.transform = 'translateY(' + (-editor.scrollTop) + 'px)';
  }
  function updateEditorMeta() {
    var pos = editor.selectionStart || 0;
    var before = editor.value.slice(0, pos);
    var line = before.split('\n').length;
    var col = pos - before.lastIndexOf('\n');
    editorMetaEl.textContent = 'Ln ' + line + ', Col ' + col;
  }
  function refreshEditorChrome() {
    var code = editor.value;
    highlightCodeEl.innerHTML = highlightSource(code, currentLang) + '\n';
    var lines = code.split('\n').length;
    if (lines !== lastLineCount) {
      lastLineCount = lines;
      var nums = '';
      for (var i = 1; i <= lines; i++) nums += i + (i < lines ? '\n' : '');
      gutterInnerEl.textContent = nums;
    }
    syncEditorScroll();
    updateEditorMeta();
  }

  /* Editor font size (persisted). */
  var editorSize = 14;
  function applyEditorSize(n) {
    editorSize = Math.max(12, Math.min(19, n));
    document.documentElement.style.setProperty('--editor-size', editorSize + 'px');
    try { localStorage.setItem('cs-editor-size', String(editorSize)); } catch (e) { /* private mode */ }
  }

  /* ---------------- script loading ---------------- */
  var scriptCache = {};
  function loadScriptOnce(url) {
    if (!scriptCache[url]) {
      scriptCache[url] = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = url; s.async = true;
        s.onload = function () { resolve(); };
        s.onerror = function () { reject(new Error('Failed to load ' + url)); };
        document.head.appendChild(s);
      });
    }
    return scriptCache[url];
  }

  function tick() { return new Promise(function (r) { setTimeout(r, 10); }); }

  /* ---------------- engines ---------------- */

  // JTS GO (built-in interpreter in jts-lang.js). ask() pauses the program
  // and waits for a line in the terminal.
  async function runJts(code) {
    await window.JTSLang.run(code, {
      print: appendOutput,
      readLineAsync: async function () {
        // ask() prints the returned line itself ("echo, like a terminal"),
        // so suppress the central terminal echo for this wait.
        var prev = termEcho;
        termEcho = false;
        try { return await waitForTerminalLine('Send EOF'); }
        finally { termEcho = prev; }
      },
      readLineSync: function () {
        return window.prompt ? window.prompt('Input:') : null;
      }
    });
  }

  /* ---------------- interactive replay engine (non-isolated hosts) ----------------
     Without SharedArrayBuffer, programs cannot pause mid-run. Instead, each
     attempt runs from the start with every line typed so far; when the program
     asks for input past the supplied lines (without EOF), the attempt aborts,
     program output produced so far is shown, and the terminal waits for the
     next line. The output sink prints only text beyond what earlier attempts
     already displayed, so prompts are not duplicated. */

  var replayCancel = false;

  function makeReplaySession() {
    return { shown: '', shownImages: 0 };
  }

  function makeAttemptSink(session, replaceOutput) {
    var pos = 0;
    var full = '';
    return {
      write: function (chunk) {
        if (!chunk) return;
        var text = String(chunk);
        if (replaceOutput) {
          full += text;
          return;
        }
        var start = Math.max(0, session.shown.length - pos);
        if (start < text.length) appendOutput(text.slice(start));
        full += text;
        pos += text.length;
      },
      full: function () { return full; },
      finish: function () {
        if (replaceOutput) {
          clearOutput();
          if (full) appendOutput(full);
        }
        session.shown = full;
      }
    };
  }

  async function runReplayInteractive(attempt, state) {
    state = state || { lines: [], eof: false };
    if (!state.lines) state.lines = [];
    for (;;) {
      if (replayCancel) throw new Error('Stopped by user');
      var res = await attempt(state.lines.slice(), !!state.eof);
      if (replayCancel) throw new Error('Stopped by user');
      if (res && res.wait) {
        var line = await waitForTerminalLine('Send EOF');
        if (replayCancel) throw new Error('Stopped by user');
        if (line === null) state.eof = true;
        else state.lines.push(String(line));
        continue;
      }
      return res;
    }
  }

  function bytesToBase64(u8) {
    var bin = '';
    for (var i = 0; i < u8.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  // Python (Pyodide)
  var pyodidePromise = null;
  var pyAttemptCtx = null;
  var pySession = null;

  function pyPreludes() { return window.CS_PY_PRELUDES || null; }

  function pyAttemptReadLine() {
    var ctx = pyAttemptCtx;
    if (!ctx) return null;
    if (ctx.lineIdx < ctx.lines.length) return String(ctx.lines[ctx.lineIdx++]);
    if (ctx.eof) return null;
    ctx.wait = true;
    return false;
  }

  function pyBytesView(v) {
    if (!v) return null;
    if (v instanceof Uint8Array) return v;
    if (typeof v.toJs === 'function') {
      try {
        var j = v.toJs();
        if (j instanceof Uint8Array) return j;
        if (j && j.buffer instanceof ArrayBuffer) return new Uint8Array(j.buffer, j.byteOffset || 0, j.byteLength || 0);
        if (j && typeof j.length === 'number') return new Uint8Array(j);
      } catch (e) { /* fall through */ }
    }
    if (v.buffer instanceof ArrayBuffer && typeof v.byteLength === 'number') {
      return new Uint8Array(v.buffer, v.byteOffset || 0, v.byteLength);
    }
    try { return new Uint8Array(v); } catch (e2) { return null; }
  }

  function pyAttemptPrint(bytesProxy, isErr) {
    var ctx = pyAttemptCtx;
    if (!ctx) return;
    var isProxy = bytesProxy && typeof bytesProxy.toJs === 'function';
    var u8 = pyBytesView(bytesProxy);
    var text = '';
    if (u8) {
      try { text = (isErr ? ctx.decErr : ctx.decOut).decode(u8, { stream: true }); }
      catch (e3) { text = ''; }
    }
    if (isProxy) { try { bytesProxy.destroy(); } catch (e4) {} }
    // Once stdin underflow has been signaled, the attempt will be aborted by
    // _CSInputWait; suppress the Python traceback Pyodide prints for it.
    if (text && !ctx.wait) ctx.sink.write(text);
  }

  function pyAttemptGuiCall(jsonStr) {
    var req;
    try { req = JSON.parse(String(jsonStr)); } catch (e) { return '{}'; }
    try {
      if (req.action === 'messagebox') {
        var opts = req.options || {};
        var kind = req.kind || 'info';
        var prefix = opts.title ? String(opts.title) + '\n\n' : '';
        var result = true;
        if (kind === 'question') result = window.confirm(prefix + String(opts.message || ''));
        else window.alert(prefix + String(opts.message || ''));
        return JSON.stringify({ result: result });
      }
      var res = applyGuiRequest(req) || {};
      if (res && typeof res.then === 'function') return '{}';
      return JSON.stringify(res);
    } catch (err) {
      return JSON.stringify({ error: String(err && err.message || err) });
    }
  }

  function pyAttemptGuiPoll() {
    var ctx = pyAttemptCtx;
    if (!ctx) return '{"event":"__end__"}';
    if (ctx.guiEventIdx < ctx.guiEvents.length) {
      return JSON.stringify(ctx.guiEvents[ctx.guiEventIdx++]);
    }
    return '{"event":"__end__"}';
  }

  function pyAttemptSendImage(b64) {
    var ctx = pyAttemptCtx;
    if (ctx) ctx.images.push(String(b64));
  }

  function setupPythonRuntime(py) {
    var pre = pyPreludes();
    if (!pre) throw new Error('Python preludes failed to load');
    py.globals.set('_read_line_js', pyAttemptReadLine);
    py.globals.set('_print_js', pyAttemptPrint);
    py.globals.set('_gui_call_js', pyAttemptGuiCall);
    py.globals.set('_gui_poll_js', pyAttemptGuiPoll);
    py.globals.set('_send_image', pyAttemptSendImage);
    py.runPython(pre.STDIN_PRELUDE);
    var rt = { py: py, tkReady: false, mplReady: false };
    try {
      // Remove Pyodide's unavailable-module markers, then install our browser shim.
      py.runPython('import sys\nfor _k in ("tkinter","tkinter.ttk","tkinter.messagebox","_tkinter"):\n    sys.modules.pop(_k, None)');
      py.runPython(pre.TK_PRELUDE);
      rt.tkReady = true;
    } catch (shimErr) { /* GUI unavailable; plain Python still works */ }
    return rt;
  }

  function ensurePyodide() {
    if (!pyodidePromise) {
      setRuntimeState('python', 'loading');
      setProgress(null);
      pyodidePromise = (async function () {
        setStatus('Loading Python runtime…', 'warn');
        await loadScriptOnce(PYODIDE_BASE + 'pyodide.js');
        var py = await window.loadPyodide({ indexURL: PYODIDE_BASE });
        py.setStdout({ batched: function (s) { appendOutput(s + '\n'); } });
        py.setStderr({ batched: function (s) { appendOutput(s + '\n'); } });
        var rt = setupPythonRuntime(py);
        setRuntimeState('python', 'ready');
        setProgress(-1);
        return rt;
      })();
      pyodidePromise.catch(function () {
        pyodidePromise = null;
        setRuntimeState('python', 'error');
        setProgress(-1);
      });
    }
    return pyodidePromise;
  }

  async function preparePythonMatplotlib(rt, code, pkgs) {
    var wants = code.indexOf('matplotlib') >= 0 ||
      (pkgs && pkgs.locked && pkgs.locked.indexOf('matplotlib') >= 0);
    if (!wants) return;
    try { await rt.py.loadPackage(['matplotlib']); } catch (e) { /* already tried */ }
    if (!rt.mplReady) {
      var pre = pyPreludes();
      try {
        rt.py.runPython(pre.MPL_PRELUDE);
        rt.mplReady = true;
      } catch (e2) { /* plotting unavailable */ }
    }
  }

  function capturePythonImageFiles(py) {
    try {
      var dirs = ['/'];
      try {
        var cwd = py.runPython("import os; os.getcwd()");
        if (cwd && String(cwd) !== '/') dirs.push(String(cwd));
      } catch (e0) { /* ignore */ }
      var seen = {};
      for (var di = 0; di < dirs.length; di++) {
        var dir = dirs[di];
        var names;
        try { names = py.FS.readdir(dir); } catch (e1) { continue; }
        for (var ni = 0; ni < names.length; ni++) {
          var nm = String(names[ni]);
          if (nm.slice(-4) !== '.png' && nm.slice(-4) !== '.svg') continue;
          var fpath = (dir === '/' ? '/' : dir.replace(/\/$/, '') + '/') + nm;
          if (seen[fpath]) continue;
          seen[fpath] = true;
          try {
            var bytes = py.FS.readFile(fpath);
            if (nm.slice(-4) === '.png') {
              addImageVisual('data:image/png;base64,' + bytesToBase64(bytes), nm);
            } else {
              addSvgVisual(new TextDecoder().decode(bytes), nm);
            }
            try { py.FS.unlink(fpath); } catch (e2) { /* ignore */ }
          } catch (e3) { /* ignore */ }
        }
      }
    } catch (e) { /* ignore */ }
  }

  async function runPythonAttempt(s, lines, eof, replaceOutput) {
    var rt = s.rt, py = rt.py;
    var sink = makeAttemptSink(s.session, replaceOutput);
    var ctx = {
      lines: lines, eof: eof, lineIdx: 0, wait: false,
      sink: sink, images: [],
      decOut: new TextDecoder(), decErr: new TextDecoder(),
      guiEvents: s.events, guiEventIdx: 0
    };
    clearTkWidgets();
    pyAttemptCtx = ctx;
    var threw = false, err = null;
    try {
      if (rt.tkReady) { try { py.runPython('_tk_reset()'); } catch (e0) { /* ignore */ } }
      if (rt.mplReady) { try { py.runPython('_plt.close("all")'); } catch (e0) { /* ignore */ } }
      var g = py.globals.get('dict')();
      g.set('__name__', '__main__');
      try {
        await py.runPythonAsync(s.code, { globals: g });
      } catch (e) {
        threw = true;
        err = e;
      } finally {
        try { g.destroy(); } catch (e1) { /* ignore */ }
      }
      try { py.runPython('import sys\nsys.stdout.flush()\nsys.stderr.flush()'); } catch (e2) { /* ignore */ }
      if (!threw && rt.mplReady) {
        try { py.runPython(pyPreludes().MPL_CAPTURE); } catch (e3) { /* ignore */ }
      }
    } finally {
      try { var tailOut = ctx.decOut.decode(); if (tailOut && !ctx.wait) sink.write(tailOut); } catch (e4) {}
      try { var tailErr = ctx.decErr.decode(); if (tailErr && !ctx.wait) sink.write(tailErr); } catch (e5) {}
      sink.finish();
      pyAttemptCtx = null;
    }
    var pyErrType = err && err.type ? String(err.type) : '';
    var isWait = threw && ctx.wait && (pyErrType === '_CSInputWait' ||
      /__cs_input_wait__|_CSInputWait/.test(String((err && err.message) || err)));
    var totalImgs = ctx.images.length;
    for (var i = s.session.shownImages; i < totalImgs; i++) {
      addImageVisual('data:image/png;base64,' + ctx.images[i], 'Matplotlib figure');
    }
    if (totalImgs > s.session.shownImages) s.session.shownImages = totalImgs;
    if (threw && !isWait) {
      // Pyodide already wrote the full traceback to stderr (streamed above);
      // name the exception in the final error line instead of "PythonError".
      throw new Error(pyErrType || (err && err.message ? err.message : String(err)));
    }
    if (isWait) return { wait: true };
    capturePythonImageFiles(py);
    return { wait: false };
  }

  async function runPythonInteractive(code, pkgs) {
    var rt = await ensurePyodide();
    var py = rt.py;
    await loadPythonPackages(py, pkgs);
    await preparePythonMatplotlib(rt, code, pkgs);
    var s = pySession = {
      rt: rt, code: code, pkgs: pkgs,
      replay: { lines: [], eof: false },
      session: makeReplaySession(),
      events: [], pendingEntries: {}, pendingOrder: [],
      active: false, busy: false
    };
    await runReplayInteractive(function (lines, eof) {
      return runPythonAttempt(s, lines, eof, false);
    }, s.replay);
    s.active = true;
  }

  function flushPythonPendingChanges(s) {
    for (var i = 0; i < s.pendingOrder.length; i++) {
      var id = s.pendingOrder[i];
      if (Object.prototype.hasOwnProperty.call(s.pendingEntries, id)) {
        s.events.push({ event: 'change', id: Number(id), value: s.pendingEntries[id] });
      }
    }
    s.pendingEntries = {};
    s.pendingOrder = [];
  }

  function handlePythonGuiEvent(ev) {
    var s = pySession;
    if (!s || !s.active || s.busy || running) return;
    if (ev.event === 'change') {
      if (!Object.prototype.hasOwnProperty.call(s.pendingEntries, ev.id)) s.pendingOrder.push(ev.id);
      s.pendingEntries[ev.id] = ev.value;
      return;
    }
    flushPythonPendingChanges(s);
    s.events.push(ev);
    s.busy = true;
    running = true;
    replayCancel = false;
    stopBtnEl.hidden = false;
    runBtn.disabled = true;
    runBtn.classList.add('running');
    runBtn.setAttribute('aria-busy', 'true');
    runLabelEl.textContent = 'Running…';
    var guiRoot = document.querySelector('.visual-card.tk-gui');
    if (guiRoot) guiRoot.classList.add('gui-busy');
    setStatus('Replaying GUI event…', 'warn');
    setProgress(null);
    (async function () {
      try {
        await runReplayInteractive(function (lines, eof) {
          return runPythonAttempt(s, lines, eof, true);
        }, s.replay);
        setStatus('Finished (exit 0)', 'ok');
      } catch (err) {
        ensureNewline();
        appendOutput('\n[Python error] ' + (err && err.message ? err.message : String(err)) + '\n');
        setStatus('Finished with errors', 'err');
      } finally {
        s.busy = false;
        running = false;
        stopBtnEl.hidden = true;
        runBtn.disabled = false;
        runBtn.classList.remove('running');
        runBtn.setAttribute('aria-busy', 'false');
        runLabelEl.textContent = 'Run';
        setProgress(-1);
        var guiRoot2 = document.querySelector('.visual-card.tk-gui');
        if (guiRoot2) guiRoot2.classList.remove('gui-busy');
      }
    })();
  }

  // C / C++ (Clang 22 → WASI) — replay engine on the main thread
  var clangToolchainPromise = null;
  var clangCache = { key: null, artifact: null, errors: null };

  function ensureClangToolchain() {
    if (!clangToolchainPromise) {
      setRuntimeState('c', 'loading');
      setRuntimeState('cpp', 'loading');
      setProgress(0);
      clangToolchainPromise = (async function () {
        setStatus('Loading Clang toolchain…', 'warn');
        await loadScriptOnce(CLANG_TOOLCHAIN_IIFE);
        var api = window.clangWasmToolchain;
        if (!api) throw new Error('Clang toolchain failed to initialize');
        var tc = await api.createToolchain({
          baseUrl: CLANG_BASE_URL,
          onProgress: function (p) {
            setProgress(p);
            setStatus('Loading Clang toolchain… ' + Math.round(p * 100) + '%', 'warn');
          }
        });
        setRuntimeState('c', 'ready');
        setRuntimeState('cpp', 'ready');
        setProgress(-1);
        return tc;
      })();
      clangToolchainPromise.catch(function () {
        clangToolchainPromise = null;
        setRuntimeState('c', 'error');
        setRuntimeState('cpp', 'error');
        setProgress(-1);
      });
    }
    return clangToolchainPromise;
  }

  async function compileClangArtifact(tc, lang, code) {
    var key = lang + '\0' + code;
    if (clangCache.key === key) {
      if (clangCache.errors) throw new Error('compile failed');
      return clangCache.artifact;
    }
    var api = window.clangWasmToolchain;
    var isC = lang === 'c';
    var captured = await tc.lock(async function () {
      return await tc.captureCompilerOutput(function () {
        return tc.runtime.compileArtifact(code, {
          language: isC ? 'C' : 'CPP',
          fileName: isC ? 'main.c' : 'main.cpp',
          compileArgs: [].concat(Array.prototype.slice.call(api.CLANG_DRIVER_DEFAULT_ARGS),
            [isC ? '-std=gnu23' : '-std=gnu++23'])
        });
      });
    });
    if (captured.error) {
      var errors = api.compilerDiagnostics(captured.raw);
      if (!errors.length) errors = [String(captured.error && captured.error.message || captured.error)];
      clangCache = { key: key, artifact: null, errors: errors };
      throw new Error('compile failed');
    }
    clangCache = { key: key, artifact: captured.result, errors: null };
    return captured.result;
  }

  function captureClangImageFiles(host) {
    if (!host || !host.rootDirectory) return;
    var wanted = {
      'output.svg': 1, 'plot.svg': 1, 'chart.svg': 1, 'image.svg': 1,
      'output.ppm': 1, 'plot.ppm': 1, 'image.ppm': 1, 'chart.ppm': 1
    };
    function walk(dir, prefix, depth) {
      if (!dir || !dir.contents || depth > 6) return;
      try {
        dir.contents.forEach(function (entry, name) {
          var path = prefix + name;
          if (entry && entry.contents) {
            walk(entry, path + '/', depth + 1);
          } else if (wanted[name]) {
            var bytes = entry.data instanceof Uint8Array
              ? entry.data
              : new Uint8Array(entry.data || []);
            if (!bytes.length) return;
            if (name.slice(-4) === '.svg') {
              addSvgVisual(new TextDecoder().decode(bytes), path);
            } else {
              addPpmVisual(bytes.slice().buffer, path);
            }
          }
        });
      } catch (err) { /* ignore */ }
    }
    walk(host.rootDirectory, '/', 0);
  }

  async function runClangInteractive(lang, code) {
    var tc = await ensureClangToolchain();
    var artifact;
    try {
      artifact = await compileClangArtifact(tc, lang, code);
    } catch (err) {
      if (clangCache.key === lang + '\0' + code && clangCache.errors) {
        appendOutput(clangCache.errors.join('\n') + '\n');
      }
      throw err;
    }
    var session = makeReplaySession();
    await runReplayInteractive(async function (lines, eof) {
      var sink = makeAttemptSink(session, false);
      var input = lines.join('\n') + (lines.length ? '\n' : '');
      var pos = 0;
      var wait = false;
      var host = null;
      var res = null;
      try {
        res = await tc.lock(async function () {
          return await tc.execute(artifact, {
            stdin: function () {
              if (pos < input.length) {
                var chunk = input.slice(pos);
                pos = input.length;
                return chunk;
              }
              if (eof) return null;
              wait = true;
              throw new Error('__CS_STDIN_WAIT__');
            },
            stdout: function (chunk) { sink.write(String(chunk)); },
            stderr: function (chunk) { sink.write(String(chunk)); },
            extraImports: function (ctx) { host = ctx.host; return {}; }
          });
        });
      } catch (err) {
        if (wait) {
          sink.finish();
          return { wait: true };
        }
        sink.finish();
        throw err;
      }
      if (wait) {
        sink.finish();
        return { wait: true };
      }
      sink.finish();
      captureClangImageFiles(host);
      var exitCode = res && res.exitCode;
      if (exitCode === null) throw new Error('compile failed');
      if (exitCode !== 0 && exitCode !== undefined) {
        ensureNewline();
        appendOutput('[program exited with code ' + exitCode + ']\n');
        throw new Error('exit ' + exitCode);
      }
      return { wait: false };
    });
  }

  // Java (javac + TeaVM → WASM) — custom replay worker, works on every host.
  var javaRuntime = null;
  var javaRuntimePromise = null;
  var javaActiveCancel = null;

  function failJavaRuntimeRequests(rt, err) {
    if (!rt || !rt.pending) return;
    Object.keys(rt.pending).forEach(function (id) {
      var p = rt.pending[id];
      delete rt.pending[id];
      try { p.reject(err); } catch (e) { /* ignore */ }
    });
  }

  function teardownJavaRuntime(err) {
    var rt = javaRuntime;
    javaRuntime = null;
    javaRuntimePromise = null;
    javaActiveCancel = null;
    if (rt) {
      try { rt.failInit(err || new Error('Java runtime stopped')); } catch (e) { /* ignore */ }
      failJavaRuntimeRequests(rt, err || new Error('Java runtime stopped'));
      try { rt.worker.terminate(); } catch (e2) { /* ignore */ }
      if (rt.blobUrl) { try { URL.revokeObjectURL(rt.blobUrl); } catch (e3) { /* ignore */ } }
    }
    setRuntimeState('java', 'idle');
    setProgress(-1);
  }

  function createJavaRuntime() {
    var mainFn = window.__csJavaWorkerMain;
    if (typeof mainFn !== 'function') throw new Error('Java worker script failed to load');
    var blob = new Blob(['(' + mainFn.toString() + ')();'], { type: 'text/javascript' });
    var blobUrl = URL.createObjectURL(blob);
    var worker = new Worker(blobUrl);
    var pending = {};
    var seq = 1;
    var initSettled = false;
    var initResolve = null, initReject = null;
    var readyPromise = new Promise(function (resolve, reject) {
      initResolve = resolve;
      initReject = reject;
    });
    function settleInit(err) {
      if (initSettled) return;
      initSettled = true;
      if (err) initReject(err); else initResolve();
    }
    var rt = {
      worker: worker,
      blobUrl: blobUrl,
      pending: pending,
      ready: false,
      readyPromise: readyPromise,
      failInit: settleInit,
      request: function (msg) {
        var id = seq++;
        msg.id = id;
        return new Promise(function (resolve, reject) {
          pending[id] = { resolve: resolve, reject: reject };
          try { worker.postMessage(msg); }
          catch (err) { delete pending[id]; reject(err); }
        });
      }
    };
    worker.onmessage = function (e) {
      var m = e.data || {};
      if (m.type === 'initialized') { rt.ready = true; settleInit(null); return; }
      if (m.type === 'init-error') { settleInit(new Error(m.error || 'Java runtime failed to initialize')); return; }
      if (m.type === 'result') {
        var p = pending[m.id];
        if (p) {
          delete pending[m.id];
          p.resolve(m);
        }
      }
    };
    worker.onerror = function (ev) {
      var msg = String(ev && ev.message ? ev.message : ev);
      var err = new Error(msg || 'Java worker error');
      settleInit(err);
      failJavaRuntimeRequests(rt, err);
      if (javaRuntime === rt) {
        javaRuntime = null;
        javaRuntimePromise = null;
        setRuntimeState('java', 'error');
        setProgress(-1);
      }
    };
    worker.postMessage({ cmd: 'init', baseUrl: JAVA_TEAVM_URL });
    return rt;
  }

  function ensureJavaRuntime() {
    if (!javaRuntimePromise) {
      setRuntimeState('java', 'loading');
      setProgress(null);
      setStatus('Loading Java runtime…', 'warn');
      var rt;
      try {
        rt = createJavaRuntime();
      } catch (err) {
        setRuntimeState('java', 'error');
        setProgress(-1);
        return Promise.reject(err);
      }
      javaRuntime = rt;
      javaRuntimePromise = rt.readyPromise.then(function () {
        if (javaRuntime === rt) {
          setRuntimeState('java', 'ready');
          setProgress(-1);
        }
        return rt;
      }, function (err) {
        if (javaRuntime === rt) {
          javaRuntime = null;
          javaRuntimePromise = null;
          try { rt.worker.terminate(); } catch (e) { /* ignore */ }
          setRuntimeState('java', 'error');
          setProgress(-1);
        }
        throw err;
      });
    }
    return javaRuntimePromise;
  }

  function requestJavaRun(rt, msg) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var cancel = function () {
        if (done) return;
        done = true;
        if (javaActiveCancel === cancel) javaActiveCancel = null;
        teardownJavaRuntime(new Error('Stopped by user'));
        reject(new Error('Stopped by user'));
      };
      javaActiveCancel = cancel;
      rt.request(msg).then(function (res) {
        if (done) return;
        done = true;
        if (javaActiveCancel === cancel) javaActiveCancel = null;
        resolve(res);
      }, function (err) {
        if (done) return;
        done = true;
        if (javaActiveCancel === cancel) javaActiveCancel = null;
        reject(err);
      });
    });
  }

  function javaMainClass(code) {
    var m = code.match(/public\s+class\s+([A-Za-z_]\w*)/) || code.match(/\bclass\s+([A-Za-z_]\w*)/);
    return m ? m[1] : 'Main';
  }

  async function runJavaInteractive(code) {
    var rt = await ensureJavaRuntime();
    var mainClass = javaMainClass(code);
    var session = makeReplaySession();
    await runReplayInteractive(async function (lines, eof) {
      var sink = makeAttemptSink(session, false);
      var input = lines.join('\n') + (lines.length ? '\n' : '');
      var res;
      try {
        res = await requestJavaRun(rt, {
          cmd: 'run', source: code, mainClass: mainClass, input: input, eof: !!eof
        });
      } catch (err) {
        sink.finish();
        throw err;
      }
      if (res.compileError) {
        var diag = res.stderr || 'compilation failed';
        sink.write(diag);
        if (diag.slice(-1) !== '\n') sink.write('\n');
        sink.finish();
        throw new Error('compile failed');
      }
      if (!eof && res.eofHit && !res.ok) {
        // The program tried to read past the supplied input: pause for a line.
        sink.write(res.stdout || '');
        sink.finish();
        return { wait: true };
      }
      sink.write(res.stdout || '');
      if (!res.ok) {
        var errText = res.stderr || res.error || 'Java failed';
        var cur = sink.full();
        if (cur && cur.slice(-1) !== '\n') sink.write('\n');
        sink.write(String(errText));
        if (String(errText).slice(-1) !== '\n') sink.write('\n');
        sink.finish();
        throw new Error('Java failed');
      }
      sink.finish();
      return { wait: false };
    });
  }

  async function runJavaBatch(code, stdinText, collectOnly) {
    var rt = await ensureJavaRuntime();
    var res = await requestJavaRun(rt, {
      cmd: 'run', source: code, mainClass: javaMainClass(code),
      input: stdinText || '', eof: true
    });
    if (res.compileError) throw new Error(res.stderr || 'compilation failed');
    var out = (res.stdout || '') + (res.stderr || '');
    if (!res.ok) {
      var errText = res.stderr || res.error || 'Java failed';
      if (collectOnly) throw new Error(errText);
      appendOutput(out);
      throw new Error('Java failed');
    }
    if (!collectOnly && out) appendOutput(out);
    return out;
  }

  /* ---------------- interactive workers (Python / C / C++) ----------------
     Workers block on SharedArrayBuffer stdin while the terminal stays
     responsive. Requires cross-origin isolation (COOP/COEP in _headers);
     without it, app.js uses the replay engines above / the Java replay
     worker, which work on file:// and plain static hosts too. */
  var canInteractive = !!(window.crossOriginIsolated &&
    typeof SharedArrayBuffer !== 'undefined' && typeof Atomics !== 'undefined');
  var pythonWorker = null;
  var clangWorker = null;
  var activeWorkerRun = null; // {kind, resolve}

  function makeSabView() {
    // ctrl[0..1] = stdin line channel, ctrl[2..3] = GUI channel, data = payload.
    var sab = new SharedArrayBuffer(16 + 65536);
    return { sab: sab, ctrl: new Int32Array(sab, 0, 4), data: new Uint8Array(sab, 16, 65536) };
  }
  function deliverLine(sabView, line) {
    if (line === null) {
      Atomics.store(sabView.ctrl, 0, 2);
    } else {
      var bytes = new TextEncoder().encode(line + '\n');
      var n = Math.min(bytes.length, 65535);
      sabView.data.set(bytes.subarray(0, n), 0);
      Atomics.store(sabView.ctrl, 1, n);
      Atomics.store(sabView.ctrl, 0, 1);
    }
    Atomics.notify(sabView.ctrl, 0);
  }
  function finishWorkerRun(result) {
    guiPolling = false;
    guiQueue = [];
    if (!activeWorkerRun) return;
    var r = activeWorkerRun.resolve;
    activeWorkerRun = null;
    r(result);
  }
  function ensureWorker(kind) {
    var existing = kind === 'python' ? pythonWorker : clangWorker;
    if (existing) return existing;
    var sabView = makeSabView();
    var worker = new Worker(kind === 'python' ? './python-worker.js' : './clang-worker.js');
    worker.onmessage = function (e) {
      var m = e.data;
      if (m.type === 'stdout' || m.type === 'stderr') {
        appendOutput(m.text);
      } else if (m.type === 'progress') {
        if (typeof m.value === 'number') {
          setProgress(m.value);
          setStatus('Loading Clang toolchain… ' + Math.round(m.value * 100) + '%', 'warn');
        } else if (m.text) {
          setStatus(m.text, 'warn');
          setProgress(null);
        }
      } else if (m.type === 'running') {
        setProgress(-1);
        setStatus('Running…', '');
        if (kind === 'python') setRuntimeState('python', 'ready');
        else { setRuntimeState('c', 'ready'); setRuntimeState('cpp', 'ready'); }
      } else if (m.type === 'stdin-request') {
        waitForTerminalLine('Send EOF').then(function (line) { deliverLine(sabView, line); });
      } else if (m.type === 'image') {
        if (m.mime === 'image/svg+xml') addSvgVisual(m.text, m.caption);
        else if (m.mime === 'image/x-ppm') addPpmVisual(m.bytes, m.caption);
        else if (m.data) addImageVisual('data:' + m.mime + ';base64,' + m.data, m.caption);
      } else if (m.type === 'gui-waiting') {
        guiSabView = sabView;
        guiPolling = true;
        flushGuiQueue(sabView);
      } else if (m.type === 'gui-request') {
        guiSabView = sabView;
        handleGuiRequest(sabView, readGuiPayload(sabView));
      } else if (m.type === 'compile-error') {
        appendOutput(m.errors.join('\n') + '\n');
        setRuntimeState('c', 'ready');
        setRuntimeState('cpp', 'ready');
      } else if (m.type === 'error') {
        finishWorkerRun({ ok: false, error: m.message });
      } else if (m.type === 'done') {
        finishWorkerRun({ ok: true, exitCode: m.exitCode });
      }
    };
    worker.onerror = function (err) {
      finishWorkerRun({ ok: false, error: String(err && err.message ? err.message : err) });
    };
    worker.postMessage({ type: 'init', sab: sabView.sab });
    if (kind === 'python') pythonWorker = worker; else clangWorker = worker;
    return worker;
  }
  function runWorker(kind, message) {
    return new Promise(function (resolve) {
      activeWorkerRun = { kind: kind, resolve: resolve };
      try {
        ensureWorker(kind).postMessage(message);
      } catch (err) {
        finishWorkerRun({ ok: false, error: String(err && err.message ? err.message : err) });
      }
    });
  }
  function stopActiveWorker() {
    replayCancel = true;
    resolveTermLine(null);
    if (pythonWorker) { pythonWorker.terminate(); pythonWorker = null; }
    if (clangWorker) { clangWorker.terminate(); clangWorker = null; }
    if (window.CS_WOJ && typeof window.CS_WOJ.dispose === 'function') {
      try { window.CS_WOJ.dispose(); } catch (e) { /* ignore */ }
    }
    if (window.CS_WOJ && typeof window.CS_WOJ.stopKotlin === 'function') {
      try { window.CS_WOJ.stopKotlin(); } catch (e) { /* ignore */ }
    }
    if (window.CS_PHP && typeof window.CS_PHP.stop === 'function') {
      try { window.CS_PHP.stop(); } catch (e) { /* ignore */ }
    }
    if (window.CS_R && typeof window.CS_R.stopR === 'function') {
      try { window.CS_R.stopR(); } catch (e) { /* ignore */ }
    }
    if (window.CS_Scala && typeof window.CS_Scala.stop === 'function') {
      try { window.CS_Scala.stop(); } catch (e) { /* ignore */ }
    }
    if (javaActiveCancel) {
      var cancelJava = javaActiveCancel;
      cancelJava();
    } else if (running && currentLang === 'java' && javaRuntime && !javaRuntime.ready) {
      teardownJavaRuntime(new Error('Stopped by user'));
    }
    finishWorkerRun({ ok: false, error: 'Stopped by user' });
  }
  var PY_LOCKED = {
    numpy: 1, pandas: 1, matplotlib: 1, scipy: 1, 'scikit-learn': 1,
    pillow: 1, beautifulsoup4: 1, lxml: 1, sympy: 1, networkx: 1,
    pyyaml: 1, cryptography: 1, requests: 1, rich: 1, tqdm: 1,
    sqlalchemy: 1, bokeh: 1, wordcloud: 1
  };
  var PY_MICROPIP = { openpyxl: 1 };
  var PY_IMPORT_MAP = {
    numpy: 'numpy', pandas: 'pandas', matplotlib: 'matplotlib', scipy: 'scipy',
    sklearn: 'scikit-learn', PIL: 'pillow', bs4: 'beautifulsoup4', lxml: 'lxml',
    sympy: 'sympy', networkx: 'networkx', openpyxl: 'openpyxl', yaml: 'pyyaml',
    cryptography: 'cryptography', requests: 'requests', rich: 'rich', tqdm: 'tqdm',
    sqlalchemy: 'sqlalchemy', bokeh: 'bokeh', wordcloud: 'wordcloud'
  };
  function pythonPackagesFor(code) {
    var locked = [], micropip = [];
    function add(pkg) {
      pkg = String(pkg || '').trim();
      if (!pkg) return;
      if (pkg.indexOf('micropip:') === 0) { pkg = pkg.slice(9).trim(); if (pkg && micropip.indexOf(pkg) < 0) micropip.push(pkg); return; }
      if (PY_MICROPIP[pkg]) {
        if (micropip.indexOf(pkg) < 0) micropip.push(pkg);
      } else if (PY_LOCKED[pkg] && locked.indexOf(pkg) < 0) {
        locked.push(pkg);
      } else if (/^[a-zA-Z0-9_.\-]+$/.test(pkg)) {
        // Unknown package: try micropip.
        if (micropip.indexOf(pkg) < 0) micropip.push(pkg);
      }
    }
    var sel = packageSelectEl.value;
    if (sel) sel.split(',').forEach(add);
    var extra = pythonPkgInputEl && pythonPkgInputEl.value ? pythonPkgInputEl.value : '';
    if (extra) extra.split(',').forEach(add);
    Object.keys(PY_IMPORT_MAP).forEach(function (mod) {
      var re = new RegExp('(^|\\n)\\s*(import|from)\\s+' + mod + '\\b');
      if (re.test(code)) add(PY_IMPORT_MAP[mod]);
    });
    return { locked: locked, micropip: micropip };
  }
  async function loadPythonPackages(py, packages) {
    var locked = (packages && packages.locked) || [];
    var micro = (packages && packages.micropip) || [];
    if (locked.length) {
      setStatus('Loading packages: ' + locked.join(', ') + '…', 'warn');
      await py.loadPackage(locked);
    }
    if (micro.length) {
      setStatus('Installing packages: ' + micro.join(', ') + '…', 'warn');
      await py.loadPackage(['micropip']);
      await py.runPythonAsync('import micropip\nawait micropip.install(' + JSON.stringify(micro) + ')');
    }
  }

  /* ---------------- visual output: plots + tkinter GUI boxes ---------------- */
  var guiWidgets = {}; // id -> {el, kind, ctx, card, itemCounter}
  var guiQueue = [];   // events waiting for the Python worker's mainloop poll
  var guiPolling = false;
  var guiSabView = null;

  function clearVisuals() {
    visualListEl.innerHTML = '';
    visualPaneEl.hidden = true;
    guiWidgets = {};
    guiQueue = [];
    guiPolling = false;
    if (pySession) { pySession.active = false; pySession = null; }
  }

  function clearTkWidgets() {
    document.querySelectorAll('.tk-gui').forEach(function (card) {
      var wasExpanded = card.classList.contains('expanded');
      card.remove();
      if (wasExpanded) document.body.style.overflow = '';
    });
    guiWidgets = {};
    if (!visualListEl.children.length) visualPaneEl.hidden = true;
  }

  function makeVisualCard(caption, bodyEl, isGui) {
    var card = document.createElement('div');
    card.className = 'visual-card' + (isGui ? ' gui-box' : '');
    var head = document.createElement('div');
    head.className = 'visual-card-head';
    var cap = document.createElement('span');
    cap.textContent = caption || '';
    cap.title = caption || '';
    var expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'btn btn-small';
    expandBtn.textContent = 'Expand';
    expandBtn.setAttribute('aria-label', 'Expand visual output');
    expandBtn.addEventListener('click', function () {
      var opening = !card.classList.contains('expanded');
      document.querySelectorAll('.visual-card.expanded').forEach(function (c) {
        c.classList.remove('expanded');
        var b = c.querySelector('.visual-card-head .btn');
        if (b) b.textContent = 'Expand';
      });
      card.classList.toggle('expanded', opening);
      expandBtn.textContent = opening ? 'Shrink' : 'Expand';
      document.body.style.overflow = opening ? 'hidden' : '';
    });
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-small';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Remove visual output');
    closeBtn.addEventListener('click', function () {
      var wasExpanded = card.classList.contains('expanded');
      card.remove();
      if (wasExpanded) document.body.style.overflow = '';
      if (!visualListEl.children.length) visualPaneEl.hidden = true;
    });
    head.appendChild(cap);
    head.appendChild(expandBtn);
    head.appendChild(closeBtn);
    card.appendChild(head);
    card.appendChild(bodyEl);
    visualListEl.appendChild(card);
    visualPaneEl.hidden = false;
    return card;
  }

  function addImageVisual(src, caption) {
    var img = document.createElement('img');
    img.src = src;
    img.alt = caption || 'Program output image';
    makeVisualCard(caption || 'Image output', img, false);
  }
  function addSvgVisual(svgText, caption) {
    var url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    addImageVisual(url, caption || 'SVG output');
  }
  function addPpmVisual(buffer, caption) {
    try {
      var bytes = new Uint8Array(buffer);
      var idx = 0;
      function nextToken() {
        while (idx < bytes.length) {
          var c = bytes[idx];
          if (c === 35) { while (idx < bytes.length && bytes[idx] !== 10) idx++; }
          else if (c === 32 || c === 9 || c === 10 || c === 13) idx++;
          else break;
        }
        var start = idx;
        while (idx < bytes.length && bytes[idx] !== 32 && bytes[idx] !== 9 && bytes[idx] !== 10 && bytes[idx] !== 13) idx++;
        return new TextDecoder().decode(bytes.slice(start, idx));
      }
      if (nextToken() !== 'P6') throw new Error('not a P6 PPM');
      var w = parseInt(nextToken(), 10), h = parseInt(nextToken(), 10), maxv = parseInt(nextToken(), 10);
      idx++; // single whitespace delimiter after maxval
      var canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      var imgData = ctx.createImageData(w, h);
      var out = imgData.data;
      var p = idx;
      for (var i = 0; i < w * h; i++) {
        for (var ch = 0; ch < 3; ch++) {
          var v;
          if (maxv > 255) { v = (bytes[p] * 256 + bytes[p + 1]) * 255 / maxv; p += 2; }
          else { v = bytes[p] * 255 / maxv; p += 1; }
          out[i * 4 + ch] = Math.round(v);
        }
        out[i * 4 + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      addImageVisual(canvas.toDataURL('image/png'), caption || 'Image output');
    } catch (e) {
      output.textContent += '[could not render PPM image: ' + e.message + ']\n';
    }
  }

  // Programs may print [[SVG]]...[[/SVG]] blocks; render them as visuals.
  function processSvgMarkers() {
    var text = output.textContent;
    if (text.indexOf('[[SVG]]') < 0) return;
    var re = /\[\[SVG\]\]([\s\S]*?)\[\[\/SVG\]\]/g;
    var matches = [], m;
    while ((m = re.exec(text)) !== null) matches.push(m);
    if (!matches.length) return;
    for (var i = 0; i < matches.length; i++) {
      addSvgVisual(matches[i][1].trim(), 'SVG plot');
      text = text.replace(matches[i][0], '[SVG plot: see Visual output below]');
    }
    output.textContent = text;
  }

  /* GUI channel (tkinter shim in the Python worker):
     ctrl[2]=0 idle, 1 = payload ready for worker, 2 = request from worker;
     ctrl[3] = payload byte length; payload JSON lives in data[]. */
  function writeGuiPayload(sabView, obj, state) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    var n = Math.min(bytes.length, 65535);
    sabView.data.set(bytes.subarray(0, n), 0);
    Atomics.store(sabView.ctrl, 3, n);
    Atomics.store(sabView.ctrl, 2, state);
    Atomics.notify(sabView.ctrl, 2);
  }
  function readGuiPayload(sabView) {
    var len = Atomics.load(sabView.ctrl, 3);
    return JSON.parse(new TextDecoder().decode(sabView.data.slice(0, len)));
  }
  function flushGuiQueue(sabView) {
    if (!guiPolling || !guiQueue.length) return;
    guiPolling = false;
    writeGuiPayload(sabView, guiQueue.shift(), 1);
  }
  function queueGuiEvent(ev) {
    if (!canInteractive) { handlePythonGuiEvent(ev); return; }
    guiQueue.push(ev);
    if (guiSabView) flushGuiQueue(guiSabView);
  }
  function handleMessageboxRequest(opts) {
    return new Promise(function (resolve) {
      var host = document.querySelector('.gui-box .gui-body') || visualListEl;
      var overlay = document.createElement('div');
      overlay.className = 'tk-dialog-overlay';
      var dialog = document.createElement('div');
      dialog.className = 'tk-dialog';
      var titleEl = document.createElement('div');
      titleEl.className = 'tk-dialog-title';
      titleEl.textContent = opts.title || '';
      var msgEl = document.createElement('div');
      msgEl.className = 'tk-dialog-message';
      msgEl.textContent = opts.message || '';
      var btnRow = document.createElement('div');
      btnRow.className = 'tk-dialog-buttons';
      (opts.buttons || ['OK']).forEach(function (label) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tk-button';
        b.textContent = label;
        b.addEventListener('click', function () {
          overlay.remove();
          resolve({ result: label === 'Yes' || label === 'OK' });
        });
        btnRow.appendChild(b);
      });
      dialog.appendChild(titleEl);
      dialog.appendChild(msgEl);
      dialog.appendChild(btnRow);
      overlay.appendChild(dialog);
      host.appendChild(overlay);
      var firstBtn = btnRow.querySelector('button');
      if (firstBtn) firstBtn.focus();
    });
  }
  function applyGuiRequest(req) {
    var opts = req.options || {};
    if (req.action === 'create') {
      if (req.kind === 'tk') {
        var body = document.createElement('div');
        body.className = 'gui-body';
        var card = makeVisualCard(opts.title || 'Tkinter GUI', body, true);
        card.classList.add('tk-gui');
        guiWidgets[req.id] = { el: body, kind: 'tk', card: card };
        return {};
      }
      var parent = (req.master && guiWidgets[req.master]) ? guiWidgets[req.master].el : null;
      if (!parent) return {};
      var el;
      if (req.kind === 'frame') {
        el = document.createElement('div');
        el.className = 'tk-frame';
      } else if (req.kind === 'label') {
        el = document.createElement('div');
        el.className = 'tk-label';
        el.textContent = opts.text !== undefined ? String(opts.text) : '';
      } else if (req.kind === 'button') {
        el = document.createElement('button');
        el.type = 'button';
        el.className = 'tk-button';
        el.textContent = opts.text !== undefined ? String(opts.text) : '';
        (function (btnId) {
          el.addEventListener('click', function () { queueGuiEvent({ event: 'click', id: btnId }); });
        })(req.id);
      } else if (req.kind === 'entry') {
        el = document.createElement('input');
        el.type = 'text';
        el.className = 'tk-entry';
        el.setAttribute('aria-label', 'GUI text entry');
        if (opts.text !== undefined) el.value = String(opts.text);
        (function (entryId) {
          el.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              queueGuiEvent({ event: 'return', id: entryId, value: el.value });
            }
          });
          el.addEventListener('input', function () {
            queueGuiEvent({ event: 'change', id: entryId, value: el.value });
          });
        })(req.id);
      } else if (req.kind === 'text') {
        el = document.createElement('textarea');
        el.className = 'tk-entry tk-text';
        el.setAttribute('aria-label', 'GUI text box');
        el.rows = parseInt(opts.height, 10) || 3;
        if (opts.width) el.cols = parseInt(opts.width, 10) || 20;
        if (opts.text !== undefined) el.value = String(opts.text);
      } else if (req.kind === 'check') {
        el = document.createElement('label');
        el.className = 'tk-check';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!opts.checked;
        var cspan = document.createElement('span');
        cspan.textContent = opts.text !== undefined ? String(opts.text) : '';
        el.appendChild(cb);
        el.appendChild(cspan);
        (function (checkId) {
          cb.addEventListener('change', function () {
            queueGuiEvent({ event: 'toggle', id: checkId, value: cb.checked });
          });
        })(req.id);
      } else if (req.kind === 'canvas') {
        el = document.createElement('canvas');
        el.className = 'tk-canvas';
        el.width = parseInt(opts.width, 10) || 200;
        el.height = parseInt(opts.height, 10) || 200;
      } else {
        el = document.createElement('div');
      }
      var bg = opts.background || opts.bg;
      if (bg && el.style) el.style.background = String(bg);
      parent.appendChild(el);
      guiWidgets[req.id] = {
        el: el, kind: req.kind, itemCounter: 0,
        ctx: el.getContext ? el.getContext('2d') : null
      };
      return {};
    }
    if (req.action === 'messagebox') return handleMessageboxRequest(opts);
    var w = guiWidgets[req.id];
    if (!w) return {};
    if (req.action === 'config') {
      if (opts.text !== undefined) {
        if (w.kind === 'check') {
          var sp = w.el.querySelector('span');
          if (sp) sp.textContent = String(opts.text);
        } else if (w.kind === 'entry' || w.kind === 'text') {
          w.el.value = String(opts.text);
        } else if (w.kind === 'label' || w.kind === 'button') {
          w.el.textContent = String(opts.text);
        }
      }
      var bg2 = opts.background || opts.bg;
      if (bg2 && w.el.style) w.el.style.background = String(bg2);
      return {};
    }
    if (req.action === 'pack' || req.action === 'grid') return {};
    if (req.action === 'title') {
      if (w.kind === 'tk' && w.card) {
        var cap = w.card.querySelector('.visual-card-head span');
        if (cap) cap.textContent = String(opts.text || 'Tkinter GUI');
      }
      return {};
    }
    if (req.action === 'destroy') {
      if (w.kind === 'tk') {
        w.card.remove();
        if (!visualListEl.children.length) visualPaneEl.hidden = true;
      } else if (w.el && w.el.remove) {
        w.el.remove();
      }
      delete guiWidgets[req.id];
      return {};
    }
    if (req.action === 'entry_get') return { value: w.el.value || '' };
    if (req.action === 'entry_set') {
      w.el.value = opts.text !== undefined ? String(opts.text) : '';
      return {};
    }
    if (req.action === 'entry_insert') {
      var txt = String(opts.text || '');
      var at = String(opts.index) === 'end' ? w.el.value.length : (parseInt(opts.index, 10) || 0);
      w.el.value = w.el.value.slice(0, at) + txt + w.el.value.slice(at);
      return {};
    }
    if (req.action === 'entry_delete') {
      var a = parseInt(opts.first, 10) || 0;
      var b = String(opts.last) === 'end' ? w.el.value.length : (parseInt(opts.last, 10) || 0);
      w.el.value = w.el.value.slice(0, a) + w.el.value.slice(b);
      return {};
    }
    if (req.action === 'canvas_add') {
      var ctx = w.ctx;
      if (!ctx) return {};
      var c = req.coords || [];
      ctx.save();
      ctx.lineWidth = parseInt(opts.width, 10) || 1;
      if (req.shape === 'line') {
        ctx.strokeStyle = opts.outline || opts.fill || '#000';
        ctx.beginPath();
        ctx.moveTo(c[0], c[1]);
        for (var li = 2; li + 1 < c.length; li += 2) ctx.lineTo(c[li], c[li + 1]);
        ctx.stroke();
      } else if (req.shape === 'rectangle') {
        if (opts.fill) { ctx.fillStyle = opts.fill; ctx.fillRect(c[0], c[1], c[2] - c[0], c[3] - c[1]); }
        if (opts.outline) { ctx.strokeStyle = opts.outline; ctx.strokeRect(c[0], c[1], c[2] - c[0], c[3] - c[1]); }
      } else if (req.shape === 'oval') {
        var cx = (c[0] + c[2]) / 2, cy = (c[1] + c[3]) / 2;
        var rx = Math.abs(c[2] - c[0]) / 2, ry = Math.abs(c[3] - c[1]) / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        if (opts.fill) { ctx.fillStyle = opts.fill; ctx.fill(); }
        if (opts.outline) { ctx.strokeStyle = opts.outline; ctx.stroke(); }
      } else if (req.shape === 'text') {
        ctx.fillStyle = opts.fill || '#000';
        ctx.font = opts.font || '14px sans-serif';
        ctx.fillText(opts.text || '', c[0], c[1]);
      }
      ctx.restore();
      w.itemCounter++;
      return { item: w.itemCounter };
    }
    if (req.action === 'canvas_delete') {
      if (w.ctx) w.ctx.clearRect(0, 0, w.el.width, w.el.height);
      return {};
    }
    if (req.action === 'text_get') return { value: w.el.value || '' };
    if (req.action === 'text_insert') {
      var ttxt = String(opts.text || '');
      if (String(opts.index) === 'end') w.el.value += ttxt;
      else w.el.value = ttxt + w.el.value;
      return {};
    }
    if (req.action === 'text_delete') { w.el.value = ''; return {}; }
    return {};
  }
  function handleGuiRequest(sabView, req) {
    var result = {};
    try { result = applyGuiRequest(req) || {}; }
    catch (e) { result = { error: String(e && e.message || e) }; }
    if (result && typeof result.then === 'function') {
      result.then(function (res) { writeGuiPayload(sabView, res || {}, 1); });
    } else {
      writeGuiPayload(sabView, result, 1);
    }
  }

  /* ---------------- Java GUI (Swing-style shim, event replay) ----------------
     TeaVM has no AWT/Swing and runs each program to completion, so a GUI
     click re-runs the whole program with the accumulated event log as
     stdin; the shim's event loop replays past clicks (rebuilding widget
     state) and applies the new one. Widget ops arrive as [[GUI]]{json}
     lines on stdout and are rendered as real HTML widgets. */
  var javaGuiState = {
    code: null, rawCode: null, events: [], widgets: {}, frameId: 0,
    rootCard: null, entrySnapshot: {}, pendingEntries: {}, busy: false, acks: {}
  };

  function isJavaGuiCode(code) {
    return /\b(JFrame|JButton|JLabel|JTextField|JPanel)\b/.test(code);
  }
  function stripJavaGuiImports(code) {
    return code.replace(/^[ \t]*import\s+(?:static\s+)?(?:javax\.swing|java\.awt)\.[\w.*]+;[ \t]*\r?\n?/gm, '');
  }
  function buildJavaWidget(op) {
    if (op.kind === 'label') {
      var d = document.createElement('div');
      d.className = 'tk-label';
      d.textContent = op.text || '';
      return d;
    }
    if (op.kind === 'panel') {
      var p = document.createElement('div');
      p.className = 'tk-frame';
      return p;
    }
    if (op.kind === 'button') {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'tk-button';
      b.textContent = op.text || '';
      b.addEventListener('click', function () { handleJavaGuiEvent({ event: 'click', id: op.id }); });
      return b;
    }
    if (op.kind === 'entry') {
      var inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'tk-entry';
      inp.setAttribute('aria-label', 'GUI text field');
      inp.value = (op.id in javaGuiState.entrySnapshot) ? javaGuiState.entrySnapshot[op.id] : (op.text || '');
      inp.addEventListener('input', function () { javaGuiState.pendingEntries[op.id] = inp.value; });
      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          handleJavaGuiEvent({ event: 'return', id: op.id, value: inp.value });
        }
      });
      return inp;
    }
    return document.createElement('div');
  }
  function applyJavaGuiOp(op) {
    if (op.op === 'create' && op.kind === 'frame') {
      var body = document.createElement('div');
      body.className = 'gui-body';
      var card = makeVisualCard(op.text || 'Java GUI', body, true);
      card.dataset.javaGui = '1';
      card.classList.add('java-gui');
      card.classList.remove('expanded');  // Start collapsed for quicker load
      javaGuiState.rootCard = card;
      javaGuiState.frameId = op.id;
      javaGuiState.widgets[op.id] = { el: body, kind: 'frame', card: card };
      var btns = card.querySelectorAll('.visual-card-head .btn');
      var closeBtn = btns[btns.length - 1];
      if (closeBtn) {
        closeBtn.addEventListener('click', function () {
          handleJavaGuiEvent({ event: 'close', id: op.id });
        });
      }
      return;
    }
    if (op.op === 'create') {
      var parentW = javaGuiState.widgets[op.master] || javaGuiState.widgets[javaGuiState.frameId];
      if (!parentW) return;
      var el = buildJavaWidget(op);
      parentW.el.appendChild(el);
      javaGuiState.widgets[op.id] = { el: el, kind: op.kind };
      return;
    }
    if (op.op === 'add') {
      var child = javaGuiState.widgets[op.id];
      var parent = javaGuiState.widgets[op.master];
      if (child && parent) parent.el.appendChild(child.el);
      return;
    }
    if (op.op === 'config') {
      var w = javaGuiState.widgets[op.id];
      if (w) {
        if (op.text !== undefined) {
          if (w.kind === 'entry') w.el.value = op.text || '';
          else w.el.textContent = op.text || '';
        }
        if (op.bg && w.el.style) w.el.style.background = op.bg;
        if (typeof op.enabled === 'boolean' && 'disabled' in w.el) w.el.disabled = !op.enabled;
      }
      return;
    }
    if (op.op === 'msg') {
      var hostEl = javaGuiState.rootCard ? javaGuiState.rootCard.querySelector('.gui-body') : null;
      if (!hostEl) return;
      var ackKey = (op.title || '') + '|' + (op.text || '');
      if (op.kind === 'info' && javaGuiState.acks[ackKey]) return;
      var overlay = document.createElement('div');
      overlay.className = 'tk-dialog-overlay';
      var dialog = document.createElement('div');
      dialog.className = 'tk-dialog';
      var titleEl = document.createElement('div');
      titleEl.className = 'tk-dialog-title';
      titleEl.textContent = op.title || '';
      var msgEl = document.createElement('div');
      msgEl.className = 'tk-dialog-message';
      msgEl.textContent = op.text || '';
      var btnRow = document.createElement('div');
      btnRow.className = 'tk-dialog-buttons';
      (op.buttons || ['OK']).forEach(function (label) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tk-button';
        b.textContent = label;
        b.addEventListener('click', function () {
          overlay.remove();
          if (op.kind === 'confirm') {
            handleJavaGuiEvent({ event: 'dialog', id: javaGuiState.frameId, value: label.toLowerCase() });
          } else {
            javaGuiState.acks[ackKey] = true;
          }
        });
        btnRow.appendChild(b);
      });
      dialog.appendChild(titleEl);
      dialog.appendChild(msgEl);
      dialog.appendChild(btnRow);
      overlay.appendChild(dialog);
      hostEl.appendChild(overlay);
      var firstBtn = btnRow.querySelector('button');
      if (firstBtn) firstBtn.focus();
      return;
    }
    if (op.op === 'title') {
      var fw = javaGuiState.widgets[op.id];
      if (fw && fw.card) {
        var cap = fw.card.querySelector('.visual-card-head span');
        if (cap) cap.textContent = op.text || 'Java GUI';
      }
      return;
    }
    if (op.op === 'ended') {
      if (javaGuiState.rootCard) {
        // Dont auto-remove the card - keep GUI box visible after program ends
        javaGuiState.rootCard = null;
        if (!visualListEl.children.length) visualPaneEl.hidden = true;
      }
    }
  }
  async function runJavaGuiProgram(code, reset) {
    var stripped = stripJavaGuiImports(code);
    javaGuiState.rawCode = code;
    if (reset || javaGuiState.code !== stripped) {
      javaGuiState.code = stripped;
      javaGuiState.events = [];
      javaGuiState.pendingEntries = {};
      javaGuiState.acks = {};
    }
    var events = javaGuiState.events;
    var input = events.length ? events.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n' : '';
    var full = (window.JAVA_GUI_SHIM || '') + '\n' + stripped;
    var outText = await runJavaBatch(full, input, true);
    var ops = [], plain = [];
    var readyLineIndex = -1;
    outText.split('\n').forEach(function (line, lineIdx) {
      if (line.indexOf('[[GUI]]') === 0) {
        try {
          var parsed = JSON.parse(line.slice(7));
          ops.push(parsed);
          if (parsed.op === 'ready' && readyLineIndex < 0) readyLineIndex = lineIdx;
        } catch (e) { /* ignore */ }
      } else {
        plain.push({ idx: lineIdx, text: line });
      }
    });
    var ended = ops.some(function (o) { return o.op === 'ended'; });
    if (reset || ended) {
      // On the first (layout) run, suppress plain lines printed after the
      // GUI became ready: the program is still "open" awaiting clicks.
      var keep = plain.filter(function (p) { return ended || readyLineIndex < 0 || p.idx < readyLineIndex; });
      var plainText = keep.map(function (p) { return p.text; }).join('\n');
      if (plainText.trim()) appendOutput(plainText.charAt(plainText.length - 1) === '\n' ? plainText : plainText + '\n');
    }
    var snapshot = {};
    Object.keys(javaGuiState.widgets).forEach(function (id) {
      var w = javaGuiState.widgets[id];
      if (w.kind === 'entry') snapshot[id] = w.el.value;
    });
    if (javaGuiState.rootCard) javaGuiState.rootCard.remove();
    javaGuiState.widgets = {};
    javaGuiState.frameId = 0;
    javaGuiState.rootCard = null;
    javaGuiState.entrySnapshot = snapshot;
    ops.forEach(applyJavaGuiOp);
  }
  async function handleJavaGuiEvent(ev) {
    if (javaGuiState.busy || running) return;
    Object.keys(javaGuiState.pendingEntries).forEach(function (id) {
      var v = javaGuiState.pendingEntries[id];
      var last = null;
      for (var i = javaGuiState.events.length - 1; i >= 0; i--) {
        if (javaGuiState.events[i].event === 'change' && javaGuiState.events[i].id === Number(id)) { last = javaGuiState.events[i]; break; }
      }
      if (!last || last.value !== v) javaGuiState.events.push({ event: 'change', id: Number(id), value: v });
    });
    javaGuiState.pendingEntries = {};
    javaGuiState.events.push(ev);
    javaGuiState.busy = true;
    running = true;
    replayCancel = false;
    stopBtnEl.hidden = false;
    runBtn.disabled = true;
    runBtn.classList.add('running');
    runBtn.setAttribute('aria-busy', 'true');
    runLabelEl.textContent = 'Running…';
    if (javaGuiState.rootCard) javaGuiState.rootCard.classList.add('gui-busy');
    setStatus('Replaying GUI event…', 'warn');
    setProgress(null);
    try {
      await runJavaGuiProgram(javaGuiState.rawCode, false);
      setStatus('Finished (exit 0)', 'ok');
    } catch (err) {
      appendOutput('\n[Java error] ' + (err && err.message ? err.message : String(err)) + '\n');
      setStatus('Finished with errors', 'err');
    } finally {
      javaGuiState.busy = false;
      running = false;
      stopBtnEl.hidden = true;
      runBtn.disabled = false;
      runBtn.classList.remove('running');
      runBtn.setAttribute('aria-busy', 'false');
      runLabelEl.textContent = 'Run';
      setProgress(-1);
      if (javaGuiState.rootCard) javaGuiState.rootCard.classList.remove('gui-busy');
    }
  }

  /* ---------------- Node.js (JavaScript) ---------------- */
  async function runNode(code) {
    // Run in a sandboxed iframe so DOM code cannot overwrite the editor UI.
    var code2 = String(code || '').replace(/(^|\n)\s*main\s*\(\s*\)\s*;?\s*$/m, '\nawait main();');
    // Make input() work even when users forget await (common in console-style snippets).
    code2 = code2.replace(/(^|[^.\w$])input\s*\(/g, function (m, p, offset) {
      var before = code2.slice(Math.max(0, offset - 20), offset);
      if (/\bawait\s+$/.test(before)) return m;
      return p + 'await input(';
    });
    var iframe = document.createElement('iframe');
    iframe.className = 'react-frame';
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.width = '100%';
    iframe.style.minHeight = '320px';
    iframe.style.border = '0';
    iframe.style.background = '#fff';
    iframe.style.borderRadius = '8px';

    var wantsDom = /\bdocument\b|\bwindow\b|\balert\s*\(|\bconfirm\s*\(|\bprompt\s*\(|\bHTMLElement\b/.test(code2);
    var visualsShown = false;
    function showVisual() {
      if (visualsShown) return;
      visualsShown = true;
      makeVisualCard('Node.js app', iframe, false);
    }
    if (wantsDom) showVisual();

    var done;
    var donePromise = new Promise(function (resolve, reject) { done = { resolve: resolve, reject: reject }; });
    var onMsg = async function (e) {
      if (e.source !== iframe.contentWindow) return;
      var d = e.data || {};
      if (d.type === 'cs-node-log') {
        appendOutput((d.args || []).join(' ') + '\n');
      } else if (d.type === 'cs-node-error') {
        appendOutput('\n[Node.js error] ' + (d.message || 'Error') + '\n');
      } else if (d.type === 'cs-node-input') {
        try {
          if (d.prompt) appendOutput(String(d.prompt));
          var line = await waitForTerminalLine('Send EOF');
          if (iframe.contentWindow) iframe.contentWindow.postMessage({ type: 'cs-node-input-result', id: d.id, value: line === null ? '' : String(line) }, '*');
        } catch (err) {
          if (iframe.contentWindow) iframe.contentWindow.postMessage({ type: 'cs-node-input-result', id: d.id, value: '' }, '*');
        }
      } else if (d.type === 'cs-node-dom') {
        showVisual();
      } else if (d.type === 'cs-node-done') {
        window.removeEventListener('message', onMsg);
        if (d.error) done.reject(new Error(d.error));
        else done.resolve();
      }
    };
    window.addEventListener('message', onMsg);

    var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>body{margin:0;font-family:system-ui,sans-serif}</style></head><body>' +
      '<script>(function(){\n' +
      'const _send=(t,p)=>parent.postMessage(Object.assign({type:t},p||{}),"*");\n' +
      'const console={log:(...a)=>_send("cs-node-log",{args:a.map(x=>typeof x==="string"?x:JSON.stringify(x))}),error:(...a)=>_send("cs-node-log",{args:["[error]",...a.map(String)]}),warn:(...a)=>_send("cs-node-log",{args:["[warn]",...a.map(String)]}),info:(...a)=>_send("cs-node-log",{args:a.map(String)})};\n' +
      'window.onerror=function(m){_send("cs-node-error",{message:String(m)});};\n' +
      'let _inputId=0; function input(promptText=""){ return new Promise((resolve)=>{ const id=++_inputId; _send("cs-node-input",{id, prompt:String(promptText||"")}); function h(e){ if(e.data&&e.data.type==="cs-node-input-result"&&e.data.id===id){ window.removeEventListener("message",h); resolve(String(e.data.value||"")); } } window.addEventListener("message",h); }); }\n' +
      'const process={stdout:{write:(s)=>_send("cs-node-log",{args:[String(s)]})},stderr:{write:(s)=>_send("cs-node-log",{args:[String(s)]})},stdin:{},argv:["node","main.js"],env:{},exit:(code)=>{throw Object.assign(new Error("process.exit("+(code||0)+")"),{__exitCode:code||0});}};\n' +
      'const _memFs={}; function _fsNorm(p){p=String(p||"").replace(/\\\\/g,"/"); if(!p.startsWith("/")) p="/"+p; while(p.indexOf("//")>=0) p=p.replace("//","/"); return p;}\n' +
      'function require(name){\n' +
      '  if(name==="readline") return {createInterface:()=>({question:(q,cb)=>input(q).then(cb),close:()=>{}})};\n' +
      '  if(name==="fs"||name==="node:fs") return {writeFileSync:(p,d)=>{_memFs[_fsNorm(p)]=String(d);},readFileSync:(p)=>{p=_fsNorm(p); if(!(p in _memFs)) throw new Error("ENOENT: "+p); return _memFs[p];},existsSync:(p)=> (_fsNorm(p) in _memFs),mkdirSync:()=>{},promises:{writeFile:async(p,d)=>{_memFs[_fsNorm(p)]=String(d);},readFile:async(p)=>{p=_fsNorm(p); if(!(p in _memFs)) throw new Error("ENOENT: "+p); return _memFs[p];}}};\n' +
      '  if(name==="path"||name==="node:path") return {join:(...a)=>{let p=a.filter(Boolean).join("/"); while(p.indexOf("//")>=0) p=p.replace("//","/"); return p;},resolve:(...a)=>_fsNorm(a.filter(Boolean).join("/")),basename:(p)=>String(p).split("/").pop(),dirname:(p)=>{const s=String(p).split("/"); s.pop(); return s.join("/")||"/";},extname:(p)=>{const b=String(p).split("/").pop(); const i=b.lastIndexOf("."); return i>0?b.slice(i):"";}};\n' +
      '  if(name==="os"||name==="node:os") return {platform:()=>"browser",arch:()=>"wasm",cpus:()=>[{model:"browser"}],homedir:()=>"/home",tmpdir:()=>"/tmp",EOL:"\\n"};\n' +
      '  if(name==="util"||name==="node:util") return {inspect:(v)=>{try{return JSON.stringify(v,null,2);}catch(e){return String(v);}},format:(...a)=>a.map(String).join(" "),promisify:(fn)=>(...args)=>new Promise((res,rej)=>fn(...args,(err,val)=>err?rej(err):res(val)))};\n' +
      '  if(name==="events"||name==="node:events") { class EventEmitter{constructor(){this._e={};} on(n,f){(this._e[n]=this._e[n]||[]).push(f); return this;} emit(n,...a){(this._e[n]||[]).forEach(f=>f(...a)); return true;} off(n,f){this._e[n]=(this._e[n]||[]).filter(x=>x!==f); return this;} } return {EventEmitter}; }\n' +
      '  if(name==="crypto"||name==="node:crypto") return {randomUUID:()=>crypto.randomUUID?crypto.randomUUID():"id-"+Math.random().toString(16).slice(2),getRandomValues:(a)=>crypto.getRandomValues(a)};\n' +
      '  if(name==="url"||name==="node:url") return {URL,URLSearchParams};\n' +
      '  if(name==="buffer"||name==="node:buffer") return {Buffer:{from:(x)=>new TextEncoder().encode(String(x)),alloc:(n)=>new Uint8Array(n)}};\n' +
      '  if(name==="assert"||name==="node:assert") { function ok(v,msg){ if(!v) throw new Error(msg||"Assertion failed"); } ok.strictEqual=(a,b,msg)=>{ if(a!==b) throw new Error(msg||("Expected "+b+" but got "+a)); }; ok.deepStrictEqual=(a,b,msg)=>{ if(JSON.stringify(a)!==JSON.stringify(b)) throw new Error(msg||"Deep strict equal failed"); }; return ok; }\n' +
      '  throw new Error("Module \\\""+name+"\\\" is not available in this browser Node shim. Built-in JS APIs are available; for full npm/Node APIs use a local Node install (browser sandbox cannot run all native Node modules).");\n' +
      '}\n' +
      'const _origAppend = Element.prototype.appendChild;\n' +
      'new MutationObserver(()=>{ if(document.body.children.length>0) _send("cs-node-dom",{}); }).observe(document.body,{childList:true,subtree:true});\n' +
      '(async function(){ try {\n' + code2.replace(/<\/script>/gi, '<\\/script>') + '\n; _send("cs-node-done",{}); } catch(e){ if(e&&e.__exitCode!==undefined){ _send("cs-node-done",{}); } else { _send("cs-node-error",{message:String(e&&e.message||e)}); _send("cs-node-done",{error:String(e&&e.message||e)}); } } })();\n' +
      '})();<\/script></body></html>';

    iframe.srcdoc = html;
    // only mount iframe if DOM is used; otherwise keep hidden
    if (wantsDom) {
      // already shown
    } else {
      // hidden holder to still run code
      iframe.style.display = 'none';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.minHeight = '0';
      document.body.appendChild(iframe);
    }

    try {
      await donePromise;
    } finally {
      window.removeEventListener('message', onMsg);
      if (!visualsShown && iframe.parentNode) iframe.remove();
    }
  }

  /* ---------------- React (Babel + ReactDOM) ---------------- */
  var reactLoadPromise = null;
  function ensureReactRuntime() {
    if (!reactLoadPromise) {
      setRuntimeState('react', 'loading');
      setStatus('Loading React runtime…', 'warn');
      reactLoadPromise = (async function () {
        await loadScriptOnce('https://unpkg.com/react@18/umd/react.development.js');
        await loadScriptOnce('https://unpkg.com/react-dom@18/umd/react-dom.development.js');
        await loadScriptOnce('https://unpkg.com/@babel/standalone/babel.min.js');
        setRuntimeState('react', 'ready');
        return true;
      })();
      reactLoadPromise.catch(function () { reactLoadPromise = null; setRuntimeState('react', 'error'); });
    }
    return reactLoadPromise;
  }

  function renderReactFrame(html) {
    var iframe = document.createElement('iframe');
    iframe.className = 'react-frame';
    iframe.setAttribute('sandbox', 'allow-scripts');
    iframe.style.width = '100%';
    iframe.style.minHeight = '320px';
    iframe.style.border = '0';
    iframe.style.background = '#fff';
    iframe.style.borderRadius = '8px';
    var card = makeVisualCard('React app', iframe, false);
    iframe.srcdoc = html;
  }

  async function runReact(code) {
    await ensureReactRuntime();
    var source = String(code || '');
    // Support common module-style snippets (import/export) in browser runtime.
    source = source.replace(/^\s*import\s+React\s*,\s*\{([^}]+)\}\s*from\s*['"]react['"];?\s*$/gm, 'const {$1} = React;');
    source = source.replace(/^\s*import\s+\{([^}]+)\}\s*from\s*['"]react['"];?\s*$/gm, 'const {$1} = React;');
    source = source.replace(/^\s*import\s+React\s+from\s*['"]react['"];?\s*$/gm, '');
    source = source.replace(/^\s*import\s+.*?;?\s*$/gm, function (m) {
      // keep non-react imports out with a clear message by leaving them as-is? better ignore react-dom too
      if (/from\s*['"]react-dom(\/client)?['"]/.test(m)) return '';
      if (/from\s*['"]react['"]/.test(m)) return '';
      return '/* unsupported import in browser React tab: ' + m.trim() + ' */';
    });
    var exportedName = null;
    source = source.replace(/^\s*export\s+default\s+function\s+([A-Za-z_]\w*)/m, function (_, name) { exportedName = name; return 'function ' + name; });
    source = source.replace(/^\s*export\s+default\s+class\s+([A-Za-z_]\w*)/m, function (_, name) { exportedName = name; return 'class ' + name; });
    source = source.replace(/^\s*export\s+default\s+/m, function () { exportedName = '__DefaultExport__'; return 'const __DefaultExport__ = '; });
    source = source.replace(/^\s*export\s+(?=function|class|const|let|var)/gm, '');

    var hasRender = /\brender\s*\(/.test(source) || /ReactDOM\.createRoot/.test(source);
    if (!hasRender) {
      if (exportedName) source += '\nrender(React.createElement(' + exportedName + '));\n';
      else if (/\bfunction\s+App\b|\bconst\s+App\b|\bclass\s+App\b/.test(source)) source += '\nrender(React.createElement(App));\n';
    }

    var transformed;
    try {
      transformed = Babel.transform(source, {
        presets: [['react', { runtime: 'classic' }], ['env', { modules: false, targets: { browsers: 'defaults' } }]],
        filename: 'App.jsx'
      }).code;
    } catch (err) {
      throw new Error('JSX compile error: ' + (err && err.message ? err.message : String(err)));
    }
    var html = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<style>body{margin:0;background:#fff;color:#111}#root{min-height:100vh}</style>' +
      '<script src="https://unpkg.com/react@18/umd/react.development.js"><\/script>' +
      '<script src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"><\/script>' +
      '</head><body><div id="root"></div><script>' +
      'const console={log:(...a)=>parent.postMessage({type:"cs-react-log",level:"log",args:a.map(String)},"*"),error:(...a)=>parent.postMessage({type:"cs-react-log",level:"error",args:a.map(String)},"*"),warn:(...a)=>parent.postMessage({type:"cs-react-log",level:"warn",args:a.map(String)},"*")};' +
      'window.onerror=function(m){parent.postMessage({type:"cs-react-log",level:"error",args:[String(m)]},"*");};' +
      'let _inputId=0; function input(promptText=""){ return new Promise((resolve)=>{ const id=++_inputId; parent.postMessage({type:"cs-react-input",id,prompt:String(promptText||"")},"*"); function h(e){ if(e.data&&e.data.type==="cs-react-input-result"&&e.data.id===id){ window.removeEventListener("message",h); resolve(String(e.data.value||"")); } } window.addEventListener("message",h); }); }' +
      'function render(el){const root=ReactDOM.createRoot(document.getElementById("root")); root.render(el);}' +
      'try{\n' + transformed.replace(/(^|[^.\w$])input\s*\(/g, function(m,p,offset){ var before = transformed.slice(Math.max(0,offset-20),offset); if(/\\bawait\\s+$/.test(before)) return m; return p + "await input("; }) + '\n}catch(e){document.getElementById("root").innerHTML="<pre style=\\"color:#b00020;padding:16px;font:14px/1.4 monospace;white-space:pre-wrap\\"></pre>";document.querySelector("pre").textContent=String(e&&e.stack||e); parent.postMessage({type:"cs-react-log",level:"error",args:[String(e&&e.message||e)]},"*");}' +
      '<\/script></body></html>';

    var onMsg = async function (e) {
      if (e.source !== iframe.contentWindow) return;
      var d = e.data || {};
      if (d.type === 'cs-react-log') {
        appendOutput((d.level === 'error' ? '[error] ' : '') + (d.args || []).join(' ') + '\n');
      } else if (d.type === 'cs-react-input') {
        if (d.prompt) appendOutput(String(d.prompt));
        var line = await waitForTerminalLine('Send EOF');
        if (iframe.contentWindow) iframe.contentWindow.postMessage({ type: 'cs-react-input-result', id: d.id, value: line === null ? '' : String(line) }, '*');
      }
    };
    window.addEventListener('message', onMsg);
    try {
      renderReactFrame(html);
      appendOutput('[React] rendered in Visual output.\n');
    } finally {
      // Keep listener for runtime console messages; remove after a while.
      setTimeout(function () { window.removeEventListener('message', onMsg); }, 30000);
    }
  }

  function isCSharpGuiCode(code) {
    return /\b(Application\.Run|System\.Windows\.Forms|MessageBox\.Show|\bButton\s+\w+\s*=|\bTextBox\s+\w+|Controls\.Add\s*\()/.test(code) || (/\bclass\s+\w+\s*:\s*Form\b/.test(code));
  }

  async function runCSharpGui(code) {
    // Minimal WinForms-like GUI shim rendered in the Visual output pane.
    var src = String(code || '').replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    var root = document.createElement('div');
    root.style.cssText = 'font-family:Segoe UI,system-ui,sans-serif;background:#f3f3f3;padding:12px;border-radius:8px;min-height:260px;color:#111;';
    var formBox = document.createElement('div');
    formBox.style.cssText = 'background:#fff;border:1px solid #bbb;border-radius:6px;max-width:520px;min-height:220px;box-shadow:0 2px 8px rgba(0,0,0,.08);overflow:hidden;';
    var titleBar = document.createElement('div');
    titleBar.style.cssText = 'background:#e8e8e8;padding:8px 10px;font-weight:600;border-bottom:1px solid #ccc;';
    titleBar.textContent = 'Form';
    var body = document.createElement('div');
    body.style.cssText = 'padding:14px;display:flex;flex-direction:column;gap:10px;align-items:flex-start;';
    formBox.appendChild(titleBar); formBox.appendChild(body); root.appendChild(formBox);

    function makeLabel() {
      var el = document.createElement('div');
      el.style.cssText = 'font-size:14px;min-height:20px;';
      el.textContent = '';
      var obj = { _el: el, get Text(){ return el.textContent; }, set Text(v){ el.textContent = String(v); } };
      return obj;
    }
    function makeButton() {
      var el = document.createElement('button');
      el.type = 'button';
      el.style.cssText = 'padding:6px 12px;border:1px solid #888;border-radius:4px;background:#efefef;cursor:pointer;font:inherit;';
      el.textContent = 'Button';
      var obj = { _el: el, Click: null, get Text(){ return el.textContent; }, set Text(v){ el.textContent = String(v); } };
      el.addEventListener('click', function(e){ if (typeof obj.Click === 'function') { try { obj.Click(obj, e); } catch(err){ appendOutput('[C# GUI error] ' + (err.message||err) + '\n'); } } });
      return obj;
    }
    function makeTextBox() {
      var el = document.createElement('input');
      el.style.cssText = 'padding:6px 8px;border:1px solid #888;border-radius:4px;font:inherit;min-width:180px;';
      var obj = { _el: el, get Text(){ return el.value; }, set Text(v){ el.value = String(v); } };
      return obj;
    }
    var Controls = { Add: function(c){ if(c && c._el) body.appendChild(c._el); } };
    var MessageBox = { Show: function(msg){ appendOutput(String(msg) + '\n'); try { window.alert(String(msg)); } catch(_){} } };
    var Application = { Run: function(f){ if(f){ if(f.Text !== undefined) titleBar.textContent = f.Text; if(f._mount) f._mount(body, titleBar); } makeVisualCard('C# GUI', root, false); appendOutput('[GUI] Window opened. Interact with the controls in Visual output.\n'); } };

    // Transform subset to JS
    var bodySrc = src;
    bodySrc = bodySrc.replace(/^\s*using\s+[^;]+;\s*$/gm, '');
    bodySrc = bodySrc.replace(/\bclass\s+([A-Za-z_]\w*)\s*:\s*Form\s*\{/g, 'class $1 { get Text(){ return this._title || "Form"; } set Text(v){ this._title=String(v); titleBar.textContent=this._title; }');
    bodySrc = bodySrc.replace(/\bclass\s+([A-Za-z_]\w*)\s*:\s*([A-Za-z_]\w*)\s*\{/g, 'class $1 extends $2 {');
    bodySrc = bodySrc.replace(/static\s+(?:void|int|Task)\s+Main\s*\([^)]*\)\s*\{/g, 'static async Main() {');
    bodySrc = bodySrc.replace(/Console\.WriteLine\s*\(/g, '__cw(');
    bodySrc = bodySrc.replace(/Console\.Write\s*\(/g, '__cww(');
    bodySrc = bodySrc.replace(/Console\.ReadLine\s*\(\s*\)/g, '(await __cr())');
    bodySrc = bodySrc.replace(/\b(public|private|protected|internal|virtual|override|sealed|readonly)\s+/g, '');
    bodySrc = bodySrc.replace(/\bnew\s+(?=(?:static\s+)?(?:void|string|int|long|double|float|bool|decimal|[A-Z][A-Za-z_]\w*)\s+[A-Za-z_]\w*\s*[\(;=])/g, '');
    // field declarations (JS class fields)
    bodySrc = bodySrc.replace(/^\s*(?:Label|Button|TextBox|Form|Control)\s+([A-Za-z_]\w*)\s*;\s*$/gm, '$1 = null;');
    bodySrc = bodySrc.replace(/^\s*(?:int|long|double|float|string|bool|decimal|var)\s+([A-Za-z_]\w*)\s*=\s*([^;]+);\s*$/gm, '$1 = $2;');
    // control creation
    bodySrc = bodySrc.replace(/\b([A-Za-z_]\w*)\s*=\s*new\s+Label\s*\(\s*\)\s*;/g, 'this.$1 = makeLabel();');
    bodySrc = bodySrc.replace(/\b([A-Za-z_]\w*)\s*=\s*new\s+Button\s*\(\s*\)\s*;/g, 'this.$1 = makeButton();');
    bodySrc = bodySrc.replace(/\b([A-Za-z_]\w*)\s*=\s*new\s+TextBox\s*\(\s*\)\s*;/g, 'this.$1 = makeTextBox();');
    // event handler +=
    bodySrc = bodySrc.replace(/([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\.Click\s*\+=\s*\(([^)]*)\)\s*=>\s*\{/g, '$1.Click = ($2) => {');
    bodySrc = bodySrc.replace(/([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\.Click\s*\+=\s*/g, '$1.Click = ');
    // Controls.Add / Text property
    bodySrc = bodySrc.replace(/\bControls\.Add\s*\(/g, 'this.Controls.Add(');
    bodySrc = bodySrc.replace(/(^|\n)(\s*)Text\s*=/g, '$1$2this.Text =');
    // common types
    bodySrc = bodySrc.replace(/\b(string|int|long|double|float|bool|decimal|var)\s+([A-Za-z_]\w*)\s*=/g, 'let $2 =');
    // typed locals
    bodySrc = bodySrc.replace(/\b([A-Z][A-Za-z_]\w*)\s+([a-z_]\w*)\s*=\s*/g, 'let $2 = ');
    // method signatures
    bodySrc = bodySrc.replace(/^(\s*)(?:string|int|long|double|float|bool|decimal|void|Task|[A-Z][A-Za-z_]\w*)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/gm, function (m, ind, name, params) {
      if (name === 'if' || name === 'for' || name === 'while' || name === 'switch' || name === 'catch' || name === 'constructor') return m;
      var p = params.replace(/\b(?:string|int|long|double|float|bool|decimal|var|object|EventArgs|[A-Z][A-Za-z_]\w*(?:<[^>]+>)?)\s+([A-Za-z_]\w*)/g, '$1');
      return ind + name + '(' + p + ') {';
    });
    bodySrc = bodySrc.replace(/\bint\.Parse\s*\(/g, 'parseInt(');
    bodySrc = bodySrc.replace(/\bdouble\.Parse\s*\(/g, 'parseFloat(');
    bodySrc = bodySrc.replace(/\bConvert\.ToInt32\s*\(/g, 'parseInt(');
    // constructor names
    (function(){
      var classNames = [];
      var re=/\bclass\s+([A-Za-z_]\w*)/g; var mm; while((mm=re.exec(bodySrc))!==null) classNames.push(mm[1]);
      classNames.forEach(function(cls){
        bodySrc = bodySrc.replace(new RegExp('(^|\\n)(\\s*)' + cls + '\\s*\\(', 'g'), '$1$2constructor(');
      });
    })();
    // inject Controls into constructors (GUI shim)
    bodySrc = bodySrc.replace(/constructor\s*\(([^)]*)\)\s*\{/g, function(m, args){
      return 'constructor(' + args + ') { this.Controls = this.Controls || Controls;';
    });
    bodySrc = bodySrc.replace(/constructor\s*\(([^)]*)\)\s*:\s*base\s*\(([^)]*)\)\s*\{/g, 'constructor($1){ super($2);');
    bodySrc = bodySrc.replace(/\$"([^"]*)"/g, function (_, s) { return '`' + s.replace(/\{([^}]+)\}/g, '${$1}') + '`'; });
    // Make plain field references inside methods resolve to this.field when they were declared as this.field
    (function(){
      var fieldNames = [];
      var re = /\bthis\.([A-Za-z_]\w+)\s*=\s*/g;
      var mm;
      while ((mm = re.exec(bodySrc)) !== null) {
        var n = mm[1];
        if (n === 'Controls' || n === 'Text' || n === '_title' || n === '_body' || n === '_titleBar' || n === '_mount' || n === '_el' || n === 'Click') continue;
        if (fieldNames.indexOf(n) < 0) fieldNames.push(n);
      }
      // also collect JS class field declarations:  name = null; / name = 0;
      var re2 = /^\s*([A-Za-z_]\w+)\s*=\s*(?:null|true|false|\d+|\"[^\"]*\"|'[^']*'|\[|\{)/gm;
      while ((mm = re2.exec(bodySrc)) !== null) {
        var n2 = mm[1];
        if (n2 === 'Controls' || n2 === 'Text') continue;
        if (fieldNames.indexOf(n2) < 0) fieldNames.push(n2);
      }
      fieldNames.forEach(function(name){
        // replace bare identifier with this.name, but not this.name, .name, let name, const name, function name, class name, name:
        var rx = new RegExp('(^|[^.\\w$])' + name + '\\b', 'g');
        bodySrc = bodySrc.replace(rx, function(m, pfx, offset){
          var before = bodySrc.slice(Math.max(0, offset - 20), offset);
          if (/\b(?:let|const|var|function|class|static|async|get|set)\s+$/.test(before)) return m;
          // don't replace object property keys like { name: ... } or name:
          var after = bodySrc.slice(offset + m.length - (pfx?0:0), offset + m.length);
          // check char after the identifier
          var idStart = offset + pfx.length;
          var afterChar = bodySrc.slice(idStart + name.length, idStart + name.length + 1);
          if (afterChar === ':') return m;
          // skip class-field declaration lines: "  name = null;" or "  name = 0;"
          var lineStart = bodySrc.lastIndexOf('\n', idStart - 1) + 1;
          var linePrefix = bodySrc.slice(lineStart, idStart);
          if (/^\s*$/.test(linePrefix)) {
            var rest = bodySrc.slice(idStart + name.length);
            if (/^\s*=\s*(?:null|true|false|\d+|"[^"]*"|'[^']*'|\[|\{)/.test(rest) && !/^\s*==/.test(rest)) {
              // looks like class field declaration - keep as-is
              return m;
            }
          }
          return pfx + 'this.' + name;
        });
      });
    })();
    var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    var __cw = function () { appendOutput(Array.prototype.slice.call(arguments).join('') + '\n'); };
    var __cww = function () { appendOutput(Array.prototype.slice.call(arguments).join('')); };
    var __cr = async function () { var line = await waitForTerminalLine('Send EOF'); return line === null ? '' : String(line); };
    var __join = function (sep, arr) { return Array.from(arr).join(sep); };
    var runSrc = bodySrc;
    if (/\bclass\s+Program\b/.test(bodySrc) && /\bstatic\s+async\s+Main\b/.test(bodySrc)) {
      runSrc = bodySrc + '\nif (typeof Program !== "undefined" && Program.Main) { await Program.Main(); }';
    }
    var fn = new AsyncFunction('__cw','__cww','__cr','__join','err','console','makeLabel','makeButton','makeTextBox','Controls','Application','MessageBox','root','body','titleBar','document','window',
      '"use strict";\n' + runSrc + '\n');
    await fn(__cw,__cww,__cr,__join,function(m){throw new Error(m);}, {log:__cw,error:__cw}, makeLabel, makeButton, makeTextBox, Controls, Application, MessageBox, root, body, titleBar, document, window);
  }

  /* ---------------- C# (small built-in interpreter) ---------------- */
  async function runCSharp(code) {
    // Minimal C# subset interpreter for common console programs.
    // Supports: using, class Program/Main, Console.Write/WriteLine/ReadLine,
    // string/int/long/double/bool/var declarations, if/else, for/while/foreach,
    // return, basic expressions, arrays/lists, string interpolation-lite via +.
    function err(msg) { throw new Error(msg); }
    function stripComments(src) {
      return src.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    }
    var src = stripComments(code);
    // Very small evaluator: transform a supported subset into JS and run.
    // This is intentionally limited (like the JTS GO interpreter) but handles
    // the shipped examples and common beginner programs.
    var js = '';
    var lines = src.split(/\r?\n/);
    var i = 0;
    function emit(s) { js += s + '\n'; }
    // collect class/method structure
    // Convert common C# syntax to JS-ish runtime calls.
    var body = src;
    // Remove using/namespace lines
    body = body.replace(/^\s*using\s+[^;]+;\s*$/gm, '');
    body = body.replace(/^\s*namespace\s+[A-Za-z_][\w.]*\s*$/gm, '');
    // class wrappers
    body = body.replace(/\bclass\s+([A-Za-z_]\w*)\s*:\s*([A-Za-z_]\w*)\s*\{/g, 'class $1 extends $2 {');
    // Main signature
    body = body.replace(/static\s+(?:void|int|Task)\s+Main\s*\([^)]*\)\s*\{/g, 'static async Main() {');
    // Console.*
    body = body.replace(/Console\.WriteLine\s*\(/g, '__cw(');
    body = body.replace(/Console\.Write\s*\(/g, '__cww(');
    body = body.replace(/Console\.ReadLine\s*\(\s*\)/g, '(await __cr())');
    // Common C# modifiers (keep meaning-light in JS)
    body = body.replace(/\b(public|private|protected|internal)\s+/g, '');
    body = body.replace(/\b(virtual|override|sealed|readonly)\s+/g, '');
    // Remove 'new' only as member modifier (before return type/name), not object creation
    body = body.replace(/\bnew\s+(?=(?:static\s+)?(?:void|string|int|long|double|float|bool|decimal|[A-Z][A-Za-z_]\w*)\s+[A-Za-z_]\w*\s*[\(;=])/g, '');
    // constructor: ClassName(...) {  -> constructor(...) {   (best-effort)
    (function () {
      // collect fields globally across classes first
      var globalFields = [];
      var fieldDeclRe = /^\s*(?:(?:public|private|protected|internal|static|readonly|virtual|override|sealed)\s+)*(?:string|int|long|double|float|bool|decimal|var|[A-Z][A-Za-z_]\w*)\s+([A-Za-z_]\w*)\s*;\s*$/gm;
      var fm;
      while ((fm = fieldDeclRe.exec(src)) !== null) { if (globalFields.indexOf(fm[1]) < 0) globalFields.push(fm[1]); }
      while ((fm = fieldDeclRe.exec(body)) !== null) { if (globalFields.indexOf(fm[1]) < 0) globalFields.push(fm[1]); }

      var re = /\bclass\s+([A-Za-z_]\w*)(\s+extends\s+[A-Za-z_]\w*)?\s*\{/g;
      var out = '', last = 0, match;
      while ((match = re.exec(body)) !== null) {
        var cls = match[1], ext = match[2] || '';
        var start = match.index;
        var brace = body.indexOf('{', start);
        var depth = 0, end = brace;
        for (var k = brace; k < body.length; k++) {
          var ch = body[k];
          if (ch === '{') depth++;
          else if (ch === '}') { depth--; if (depth === 0) { end = k; break; } }
        }
        var inner = body.slice(brace + 1, end);
        var fixed = inner.replace(new RegExp('(^|\\n)(\\s*)' + cls + '\\s*\\(', 'g'), '$1$2constructor(');
        fixed = fixed.replace(/constructor\s*\(([^)]*)\)\s*:\s*base\s*\(([^)]*)\)\s*\{/g, 'constructor($1) { super($2);');
        // remove typed field declarations
        fixed = fixed.replace(/^\s*(?:string|int|long|double|float|bool|decimal|var|[A-Z][A-Za-z_]\w*)\s+([A-Za-z_]\w*)\s*;\s*$/gm, '/* field $1 */');
        fixed = fixed.replace(/^\s*([A-Za-z_]\w*)\s*;\s*$/gm, function (_m, n) { return (n === 'constructor' ? _m : '/* field ' + n + ' */'); });
        globalFields.forEach(function (f) { fixed = fixed.replace(new RegExp('\\b' + f + '\\b', 'g'), 'this.' + f); });
        fixed = fixed.replace(/\bthis\.this\./g, 'this.');
        // clean constructor params again
        fixed = fixed.replace(/\bconstructor\s*\(([^)]*)\)\s*\{/g, function (_m2, params) {
          var p = params.replace(/\b(?:let|string|int|long|double|float|bool|decimal|var|[A-Z][A-Za-z_]\w*(?:<[^>]+>)?)\s+([A-Za-z_]\w*)/g, '$1');
          return 'constructor(' + p + ') {';
        });
        out += body.slice(last, start) + 'class ' + cls + ext + ' {' + fixed + '}';
        last = end + 1;
        re.lastIndex = last;
      }
      if (last > 0) body = out + body.slice(last);
    })();
    // : base(...) after constructor params (fallback)
    body = body.replace(/constructor\s*\(([^)]*)\)\s*:\s*base\s*\(([^)]*)\)\s*\{/g, 'constructor($1) { super($2);');
    // types
    body = body.replace(/\b(string|int|long|double|float|bool|decimal|var)\s+([A-Za-z_]\w*)\s*=/g, 'let $2 =');
    body = body.replace(/\b(string|int|long|double|float|bool|decimal)\s+([A-Za-z_]\w*)\s*(;|\))/g, 'let $2$3');
    body = body.replace(/\b(List\s*<[^>]+>|Dictionary\s*<[^>]+>|IEnumerable\s*<[^>]+>)\s+([A-Za-z_]\w*)\s*=/g, 'let $2 =');
    // typed locals with user-defined types: Animal a = ...  (simple heuristic)
    body = body.replace(/\b([A-Z][A-Za-z_]\w*)\s+([a-z_]\w*)\s*=\s*/g, 'let $2 = ');
    // fields: let Name; inside class -> just Name; (JS class field loose style) /  remove "let " for simple field declarations
    body = body.replace(/^(\s*)let\s+([A-Za-z_]\w*)\s*;\s*$/gm, '$1$2;');
    // method return types: string Speak() {  -> Speak() {  (simple)
    body = body.replace(/^(\s*)(?:string|int|long|double|float|bool|decimal|void|Task|[A-Z][A-Za-z_]\w*)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/gm, function (m, ind, name, params) {
      if (name === 'if' || name === 'for' || name === 'while' || name === 'switch' || name === 'catch' || name === 'constructor') return m;
      // clean param types
      var p = params.replace(/\b(?:string|int|long|double|float|bool|decimal|var|[A-Z][A-Za-z_]\w*(?:<[^>]+>)?)\s+([A-Za-z_]\w*)/g, '$1');
      return ind + name + '(' + p + ') {';
    });
    // constructor/base cleanup
    body = body.replace(/\bconstructor\s*\(([^)]*)\)\s*\{/g, function (m, params) {
      var p = params.replace(/\b(?:let|string|int|long|double|float|bool|decimal|var|[A-Z][A-Za-z_]\w*(?:<[^>]+>)?)\s+([A-Za-z_]\w*)/g, '$1');
      return 'constructor(' + p + ') {';
    });
    body = body.replace(/\)\s*:\s*base\s*\(([^)]*)\)\s*\{/g, ') { super($1);');
    // foreach
    body = body.replace(/foreach\s*\(\s*(?:var|let|[A-Za-z_][\w<>,\s]*)\s+([A-Za-z_]\w*)\s+in\s+([^\)]+)\)/g, 'for (const $1 of $2)');
    // new List<int> { ... }
    body = body.replace(/new\s+List\s*<[^>]+>\s*\{([^}]*)\}/g, '[$1]');
    body = body.replace(/new\s+List\s*<[^>]+>\s*\(\s*\)/g, '[]');
    // string.Join
    body = body.replace(/string\.Join\s*\(/g, '__join(');
    // int.Parse / Convert.ToInt32 / double.Parse
    body = body.replace(/\bint\.Parse\s*\(/g, 'parseInt(');
    body = body.replace(/\bdouble\.Parse\s*\(/g, 'parseFloat(');
    body = body.replace(/\bConvert\.ToInt32\s*\(/g, 'parseInt(');
    // .Length -> .length, .Count -> .length
    body = body.replace(/\.Length\b/g, '.length');
    body = body.replace(/\.Count\b/g, '.length');
    // .Add(
    body = body.replace(/\.Add\s*\(/g, '.push(');
    // .Sort()
    body = body.replace(/\.Sort\s*\(\s*\)/g, '.sort((a,b)=>a-b)');
    body = body.replace(/\.Sum\s*\(\s*\)/g, '.reduce((a,b)=>a+b,0)');
    body = body.replace(/\.Max\s*\(\s*\)/g, '.reduce((a,b)=>Math.max(a,b))');
    body = body.replace(/\.Min\s*\(\s*\)/g, '.reduce((a,b)=>Math.min(a,b))');
    // $"" interpolation -> template literal (simple cases)
    body = body.replace(/\$"([^"]*)"/g, function (_, s) {
      return '`' + s.replace(/\{([^}]+)\}/g, '${$1}') + '`';
    });
    // Arrays: int[] a = { ... };  int[] b = new int[n];
    body = body.replace(/\b(?:int|long|double|float|string|bool|char)\[\]\s+([A-Za-z_]\w*)\s*=\s*\{([^}]*)\}\s*;/g, 'let $1 = [$2];');
    body = body.replace(/\bnew\s+(?:int|long|double|float|string|bool|char)\s*\[\s*([^\]]+)\s*\]/g, 'new Array(Number($1)).fill(0)');
    body = body.replace(/\b(?:int|long|double|float|string|bool|char)\[\]\s+([A-Za-z_]\w*)\s*=/g, 'let $1 =');
    // Typed catch clauses: catch (Exception e)
    body = body.replace(/\bcatch\s*\(\s*[A-Za-z_]\w*\s+([A-Za-z_]\w*)\s*\)/g, 'catch ($1)');

    var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    var __cw = function () { appendOutput(Array.prototype.slice.call(arguments).join('') + '\n'); };
    var __cww = function () { appendOutput(Array.prototype.slice.call(arguments).join('')); };
    var __cr = async function () { var line = await waitForTerminalLine('Send EOF'); return line === null ? '' : String(line); };
    var __join = function (sep, arr) { return Array.from(arr).join(sep); };

    // Find Program.Main or top-level statements.
    var runSrc;
    var prelude = 'class Exception extends Error { constructor(m){ super(String(m)); this.message = String(m); } get Message(){ return this.message; } }\n';
    if (/\bclass\s+Program\b/.test(body) && /\bstatic\s+async\s+Main\b/.test(body)) {
      runSrc = prelude + body + '\nif (typeof Program !== "undefined" && Program.Main) { await Program.Main(); } else { err("No Program.Main() found."); }';
    } else {
      runSrc = prelude + body;
    }

    try {
      var fn = new AsyncFunction('__cw', '__cww', '__cr', '__join', 'err', 'console',
        '"use strict";\n' + runSrc + '\n');
      await fn(__cw, __cww, __cr, __join, err, { log: __cw, error: __cw });
    } catch (e) {
      throw e;
    }
  }

  /* ---------------- WASM-OJ toolchains (Go, Rust, TypeScript) ---------------- */

  async function runWASMOJ(lang) {
    if (!window.CS_WOJ) throw new Error('Go and Rust toolchains are not loaded');
    setRuntimeState(lang, 'loading');
    setStatus('Loading ' + LANGS[lang].runtime + '…', 'warn');
    setProgress(null);
    try {
      var res = await window.CS_WOJ.compileAndRunInteractive(lang, editor.value, {
        /* Each attempt re-runs the program from the start, so replace the
           terminal contents instead of appending (the app.js replaceOutput
           mode used by the other replay engines). */
        onAttempt: function (text) { clearOutput(); if (text) appendOutput(text); },
        onInput: async function () {
          return await waitForTerminalLine('Send EOF');
        },
        maxInputLines: 50
      });
      if (res && typeof res.code === 'number' && res.code !== 0) {
        appendOutput('\n[program exited with code ' + res.code + ']\n');
      }
      setRuntimeState(lang, 'ready');
    } catch (err) {
      setRuntimeState(lang, 'error');
      throw err;
    }
  }

  async function runGo(code) { await runWASMOJ('go'); }
  async function runRust(code) { await runWASMOJ('rust'); }
  async function runTypeScript(code) { await runWASMOJ('typescript'); }

  /* ---------------- PHP (php-wasm) ---------------- */

  async function runPHP(code) {
    if (!window.CS_PHP) throw new Error('PHP engine not loaded');
    setRuntimeState('php', 'loading');
    setStatus('Loading PHP 8.4…', 'warn');
    setProgress(null);
    try {
      await window.CS_PHP.runPhp(code, {
        onAttempt: function (text) { clearOutput(); if (text) appendOutput(text); },
        onInput: async function () {
          return await waitForTerminalLine('Send EOF');
        },
        maxInputLines: 50
      });
      setRuntimeState('php', 'ready');
    } catch (err) {
      setRuntimeState('php', 'error');
      throw err;
    }
  }

  /* ---------------- Kotlin (K2/Wasm) ---------------- */

  async function runKotlin(code) {
    if (!window.CS_WOJ || !window.CS_WOJ.kotlinCompileAndRun) throw new Error('Kotlin engine not loaded');
    if (/\b(readln|readlnOrNull|readLine)\s*\(/.test(String(code || ''))) {
      appendOutput('[Kotlin] Note: keyboard input (readln/readLine) is not supported in the browser runtime yet, so those calls will fail. This program continues without input.\n');
    }
    setRuntimeState('kotlin', 'loading');
    setStatus('Loading Kotlin compiler (first run downloads ~75 MB)…', 'warn');
    setProgress(null);
    try {
      await window.CS_WOJ.kotlinCompileAndRun(code, {
        onOutput: function (chunk) { appendOutput(chunk); },
        onDiagnostic: function (d) { appendOutput('[Kotlin diagnostic] ' + (d.message || String(d)) + '\n'); }
      });
      setRuntimeState('kotlin', 'ready');
    } catch (err) {
      setRuntimeState('kotlin', 'error');
      throw err;
    }
  }

  /* ---------------- R (webR) ---------------- */

  async function runRLang(code) {
    if (!window.CS_R) throw new Error('R engine not loaded');
    setRuntimeState('r', 'loading');
    setStatus('Loading R runtime…', 'warn');
    setProgress(null);
    try {
      await window.CS_R.runR(code, {
        onAttempt: function (text) { clearOutput(); if (text) appendOutput(text); },
        onImage: function (b64, name) {
          addImageVisual('data:image/png;base64,' + b64, 'R plot ' + name);
        },
        onInput: async function () {
          return await waitForTerminalLine('Send EOF');
        },
        maxInputLines: 50
      });
      setRuntimeState('r', 'ready');
    } catch (err) {
      setRuntimeState('r', 'error');
      throw err;
    }
  }

  /* ---------------- SQL / Oracle (sql.js) ---------------- */

  async function runSQL(code, dialect) {
    if (!window.CS_SQL_ENGINE) throw new Error('SQL engine not loaded');
    setStatus('Running SQL (' + dialect + ')…', '');
    await window.CS_SQL_ENGINE.run(String(code || ''), {
      dialect: dialect,
      onOutput: function (t) { appendOutput(t); }
    });
  }

  async function runSql(code) { await runSQL(code, 'sqlite'); }
  async function runOracle(code) {
    appendOutput('[Oracle DB] Oracle-dialect SQL runs on the built-in SQL engine; server-only Oracle features are not available.\n');
    await runSQL(code, 'oracle');
  }

  /* ---------------- AngularJS ---------------- */

  async function runAngularJS(code) {
    if (!window.CS_AngularJS) throw new Error('AngularJS runner not loaded');
    clearVisuals();
    await window.CS_AngularJS.runAngularJS(code);
  }

  /* ---------------- Scala (real compiler) & PyPy3 (fallback) ---------------- */

  async function runScala(code) {
    if (!window.CS_Scala) throw new Error('Scala engine not loaded');
    setRuntimeState('scala', 'loading');
    setStatus('Loading the Scala 3 compiler (first run downloads ~62 MB)…', 'warn');
    setProgress(null);
    var attempts = 0;
    try {
      await window.CS_Scala.runScala(code, {
        onStatus: function (text) { if (text) setStatus(text, 'warn'); },
        onAttempt: function (text) { clearOutput(); if (text) appendOutput(text); },
        onInput: async function () {
          if (++attempts > 50) return null;
          return await waitForTerminalLine('Send EOF');
        }
      });
      setRuntimeState('scala', 'ready');
    } catch (err) {
      setRuntimeState('scala', 'error');
      throw err;
    } finally {
      setProgress(-1);
    }
  }

  async function runPyPy(code) {
    /* Honest fallback: no verified PyPy3 WebAssembly build exists yet
       (pypyjs is PyPy 2.7 asm.js, unmaintained). Run the program on the real
       CPython/WebAssembly runtime we have (Pyodide) and say so. */
    appendOutput('[PyPy3] A PyPy3 browser build is not available yet; running this program on the compatible Python runtime instead.\n');
    var pkgs = pythonPackagesFor(code);
    if (canInteractive) {
      var pres = await runWorker('python', { type: 'run', code: code, packages: pkgs.locked, micropip: pkgs.micropip });
      if (!pres.ok) throw new Error(pres.error || 'Python failed');
    } else {
      await runPythonInteractive(code, pkgs);
    }
  }

  /* ---------------- run / UI ---------------- */

  async function runCode() {
    if (running) return;
    running = true;
    replayCancel = false;
    stopBtnEl.hidden = false;
    runBtn.disabled = true;
    runBtn.classList.add('running');
    runBtn.setAttribute('aria-busy', 'true');
    runLabelEl.textContent = 'Running…';
    clearOutput();
    clearVisuals();
    var code = editor.value;
    setStatus('Running…', '');
    setProgress(null);
    await tick(); // let the status paint before a synchronous engine blocks
    var ok = true;
    try {
      if (currentLang === 'jts') {
        await runJts(code);
      } else if (currentLang === 'python') {
        var pkgs = pythonPackagesFor(code);
        if (canInteractive) {
          var pres = await runWorker('python', {
            type: 'run', code: code, packages: pkgs.locked, micropip: pkgs.micropip
          });
          if (!pres.ok) throw new Error(pres.error || 'Python failed');
        } else {
          await runPythonInteractive(code, pkgs);
        }
      } else if (currentLang === 'c' || currentLang === 'cpp') {
        if (canInteractive) {
          var cres = await runWorker('clang', {
            type: 'run', lang: currentLang, code: code, baseUrl: CLANG_BASE_URL
          });
          if (!cres.ok) throw new Error(cres.error || 'C/C++ failed');
          if (cres.exitCode === null) throw new Error('compile failed');
          if (cres.exitCode !== 0) {
            appendOutput('[program exited with code ' + cres.exitCode + ']\n');
            throw new Error('exit ' + cres.exitCode);
          }
        } else {
          await runClangInteractive(currentLang, code);
        }
      } else if (currentLang === 'java') {
        if (isJavaGuiCode(code)) {
          await runJavaGuiProgram(code, true);
        } else {
          await runJavaInteractive(code);
        }
      } else if (currentLang === 'csharp') {
        if (isCSharpGuiCode(code)) {
          await runCSharpGui(code);
        } else {
          await runCSharp(code);
        }
      } else if (currentLang === 'node') {
        await runNode(code);
      } else if (currentLang === 'react') {
        await runReact(code);
      } else if (currentLang === 'go') {
        await runGo(code);
      } else if (currentLang === 'rust') {
        await runRust(code);
      } else if (currentLang === 'typescript') {
        await runTypeScript(code);
      } else if (currentLang === 'php') {
        await runPHP(code);
      } else if (currentLang === 'kotlin') {
        await runKotlin(code);
      } else if (currentLang === 'r') {
        await runRLang(code);
      } else if (currentLang === 'sql') {
        await runSql(code);
      } else if (currentLang === 'oracle') {
        await runOracle(code);
      } else if (currentLang === 'angular') {
        await runAngularJS(code);
      } else if (currentLang === 'scala') {
        await runScala(code);
      } else if (currentLang === 'pypy') {
        await runPyPy(code);
      }
    } catch (err) {
      ok = false;
      ensureNewline();
      appendOutput('\n[' + LANGS[currentLang].label + ' error] ' + (err && err.message ? err.message : String(err)) + '\n');
    } finally {
      running = false;
      runBtn.disabled = false;
      runBtn.classList.remove('running');
      runBtn.setAttribute('aria-busy', 'false');
      runLabelEl.textContent = 'Run';
      stopBtnEl.hidden = true;
      resolveTermLine(null);
      setProgress(-1);
      setStatus(ok ? 'Finished (exit 0)' : 'Finished with errors', ok ? 'ok' : 'err');
    }
  }

  function fillExamples(lang) {
    exampleSelect.innerHTML = '';
    var examples = EXAMPLES[lang] || {};
    Object.keys(examples).forEach(function (key) {
      var opt = document.createElement('option');
      opt.value = key;
      opt.textContent = examples[key].title;
      exampleSelect.appendChild(opt);
    });
  }

  function loadExample(lang, key) {
    var examples = EXAMPLES[lang] || {};
    var keys = Object.keys(examples);
    if (!keys.length) { editor.value = ''; exampleSelect.value = ''; clearOutput(); refreshEditorChrome(); return; }
    if (!examples[key]) key = keys[0];
    var ex = examples[key];
    editor.value = ex.code;
    editor.scrollTop = 0;
    editor.scrollLeft = 0;
    exampleSelect.value = key;
    clearOutput();
    refreshEditorChrome();
  }

  function saveCurrent() {
    saved[currentLang] = { code: editor.value, example: exampleSelect.value };
  }

  function syncLangTabs(lang) {
    document.querySelectorAll('.lang-tab').forEach(function (b) {
      var on = b.getAttribute('data-lang') === lang;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
  }

  function switchLang(lang) {
    if (lang === currentLang) return;
    saveCurrent();
    currentLang = lang;
    if (langNoticeEl) { langNoticeEl.hidden = true; langNoticeEl.textContent = ''; }
    syncLangTabs(lang);
    fileNameEl.textContent = LANGS[lang].file;
    langNoteEl.textContent = LANGS[lang].note;
    packageSelectEl.hidden = lang !== 'python';
    if (pythonPkgInputEl) pythonPkgInputEl.hidden = lang !== 'python';
    fillExamples(lang);
    var s = saved[lang];
    if (s) {
      editor.value = s.code; exampleSelect.value = s.example;
      editor.scrollTop = 0;
      editor.scrollLeft = 0;
      clearOutput();
      refreshEditorChrome();
    } else {
      loadExample(lang, Object.keys(EXAMPLES[lang])[0]);
    }
    paintRuntimeBadge();
    setStatus(runtimeState[lang] === 'ready' ? LANGS[lang].runtime + ' ready' : 'Ready',
      runtimeState[lang] === 'ready' ? 'ok' : '');
    document.title = 'CODE SQUARED — ' + LANGS[lang].label;
  }

  function downloadSource() {
    var name = LANGS[currentLang].file;
    if (currentLang === 'java') name = javaMainClass(editor.value) + '.java';
    var blob = new Blob([editor.value], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Downloaded ' + name);
  }

  /* Share URL: encode {lang, code} in the location hash (unicode-safe). */
  var MAX_SHARE_CODE_BYTES = 6000;
  var MAX_SHARE_HASH_LEN = 16000;
  function encodeState() {
    var obj = { lang: currentLang, code: editor.value };
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }
  function decodeState(hash) {
    try {
      if (typeof hash !== 'string' || !hash || hash.length > MAX_SHARE_HASH_LEN) return false;
      var bin = atob(hash);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var obj = JSON.parse(new TextDecoder().decode(bytes));
      if (obj && typeof obj.lang === 'string' && Object.prototype.hasOwnProperty.call(LANGS, obj.lang) &&
          typeof obj.code === 'string' && obj.code.length <= 20000) {
        currentLang = obj.lang;
        syncLangTabs(obj.lang);
        fileNameEl.textContent = LANGS[obj.lang].file;
        langNoteEl.textContent = LANGS[obj.lang].note;
        fillExamples(obj.lang);
        editor.value = obj.code;
        packageSelectEl.hidden = obj.lang !== 'python';
        if (pythonPkgInputEl) pythonPkgInputEl.hidden = obj.lang !== 'python';
        paintRuntimeBadge();
        refreshEditorChrome();
        document.title = 'CODE SQUARED — ' + LANGS[obj.lang].label;
        if (langNoticeEl) { langNoticeEl.hidden = true; langNoticeEl.textContent = ''; }
        return true;
      }
    } catch (e) { /* fall through to default example */ }
    return false;
  }

  /* ---------------- wire up ---------------- */
  document.querySelectorAll('.lang-tab').forEach(function (b) {
    b.addEventListener('click', function () { switchLang(b.getAttribute('data-lang')); });
  });
  runBtn.addEventListener('click', runCode);
  document.getElementById('clearBtn').addEventListener('click', clearOutput);
  document.getElementById('clearVisualsBtn').addEventListener('click', clearVisuals);
  document.getElementById('downloadBtn').addEventListener('click', downloadSource);
  stopBtnEl.addEventListener('click', stopActiveWorker);

  // Drag the visual output pane taller/shorter.
  (function () {
    var handle = document.getElementById('visualResizeHandle');
    var pane = visualPaneEl;
    if (!handle || !pane) return;
    var drag = null;

    function clamp(h) {
      var maxH = Math.max(140, Math.floor(window.innerHeight * 0.8));
      return Math.max(140, Math.min(maxH, h));
    }
    function setHeight(h) { pane.style.height = clamp(h) + 'px'; }

    handle.addEventListener('pointerdown', function (e) {
      if (e.button !== 0) return;
      drag = { y: e.clientY, h: pane.getBoundingClientRect().height, pointerId: e.pointerId };
      handle.classList.add('dragging');
      handle.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    handle.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      // Dragging up increases the pane height.
      setHeight(drag.h + (drag.y - e.clientY));
    });
    function endDrag(e) {
      if (!drag || (e && e.pointerId !== drag.pointerId)) return;
      drag = null;
      handle.classList.remove('dragging');
    }
    handle.addEventListener('pointerup', endDrag);
    handle.addEventListener('pointercancel', endDrag);

    // Keyboard support for accessibility.
    handle.addEventListener('keydown', function (e) {
      var h = pane.getBoundingClientRect().height;
      if (e.key === 'ArrowUp') { setHeight(h + 24); e.preventDefault(); }
      else if (e.key === 'ArrowDown') { setHeight(h - 24); e.preventDefault(); }
      else if (e.key === 'Home') { setHeight(140); e.preventDefault(); }
      else if (e.key === 'End') { setHeight(Math.floor(window.innerHeight * 0.8)); e.preventDefault(); }
    });

    window.addEventListener('resize', function () {
      if (pane.style.height) setHeight(parseFloat(pane.style.height) || pane.getBoundingClientRect().height);
    });
  })();
  termInputEl.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); e.stopPropagation(); resolveTermLine(null);
    } else if (e.key === 'Enter') {
      e.preventDefault(); e.stopPropagation(); resolveTermLine(termInputEl.value);
    } else if (e.key === 'd' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault(); e.stopPropagation(); resolveTermLine(null);
    }
  });
  termEofBtnEl.addEventListener('click', function () { resolveTermLine(null); });
  document.getElementById('copyOutputBtn').addEventListener('click', async function () {
    if (!output.textContent) { toast('Terminal is empty'); return; }
    try {
      await navigator.clipboard.writeText(output.textContent);
      toast('Output copied');
    } catch (e) {
      toast('Copy failed. Select the output, then copy it manually.');
    }
  });
  document.getElementById('fontUpBtn').addEventListener('click', function () { applyEditorSize(editorSize + 1); });
  document.getElementById('fontDownBtn').addEventListener('click', function () { applyEditorSize(editorSize - 1); });

  editor.addEventListener('input', refreshEditorChrome);
  editor.addEventListener('scroll', syncEditorScroll);
  editor.addEventListener('keyup', updateEditorMeta);
  editor.addEventListener('click', updateEditorMeta);
  editor.addEventListener('select', updateEditorMeta);

  exampleSelect.addEventListener('change', function () {
    loadExample(currentLang, exampleSelect.value);
  });
  document.getElementById('loadExampleBtn').addEventListener('click', function () {
    loadExample(currentLang, exampleSelect.value);
    setStatus('Example loaded', 'ok');
  });
  document.getElementById('shareBtn').addEventListener('click', async function () {
    var shareBytes = new TextEncoder().encode(editor.value).length;
    if (shareBytes > MAX_SHARE_CODE_BYTES) {
      setStatus('Code is too long to share (limit ' + MAX_SHARE_CODE_BYTES + ' bytes).', 'err');
      toast('Code is too long to share');
      return;
    }
    location.hash = encodeState();
    try {
      await navigator.clipboard.writeText(location.href);
      setStatus('Share URL copied', 'ok');
      toast('Share URL copied');
    } catch (e) {
      setStatus('URL updated in address bar', 'ok');
      toast('Share link is in the address bar');
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      document.querySelectorAll('.visual-card.expanded').forEach(function (card) {
        card.classList.remove('expanded');
        var btn = card.querySelector('.visual-card-head .btn');
        if (btn) btn.textContent = 'Expand';
      });
      document.body.style.overflow = '';
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (isTermWaiting()) resolveTermLine(null); else runCode();
    }
    if (e.key === 'Tab' && document.activeElement === editor) {
      e.preventDefault();
      var start = editor.selectionStart, end = editor.selectionEnd;
      editor.value = editor.value.substring(0, start) + '    ' + editor.value.substring(end);
      editor.selectionStart = editor.selectionEnd = start + 4;
      refreshEditorChrome();
    }
  });

  fileNameEl.textContent = LANGS[currentLang].file;
  langNoteEl.textContent = LANGS[currentLang].note;
  document.title = 'CODE SQUARED — ' + LANGS[currentLang].label;
  if (langNoticeEl) {
    langNoticeEl.textContent = langNoticeText || '';
    langNoticeEl.hidden = !langNoticeText;
  }
  syncLangTabs(currentLang);
  try {
    var _qOnly = new URLSearchParams(location.search).get('only');
    if (_qOnly === '1' || _qOnly === 'true') {
      document.querySelectorAll('.lang-tab').forEach(function (b) { if (b.getAttribute('data-lang') !== currentLang) b.style.display = 'none'; });
    }
  } catch (_) {}
  packageSelectEl.hidden = currentLang !== 'python';
  if (pythonPkgInputEl) pythonPkgInputEl.hidden = currentLang !== 'python';
  fillExamples(currentLang);
  try {
    var savedSize = parseInt(localStorage.getItem('cs-editor-size'), 10);
    if (!isNaN(savedSize)) editorSize = savedSize;
  } catch (e) { /* storage unavailable */ }
  applyEditorSize(editorSize);
  paintRuntimeBadge();
  var handoff = null;
  try {
    var raw = localStorage.getItem('code_squared_problem_handoff');
    if (raw) { handoff = JSON.parse(raw); localStorage.removeItem('code_squared_problem_handoff'); }
  } catch (_) { handoff = null; }
  if (handoff && handoff.lang && LANGS[handoff.lang]) {
    currentLang = handoff.lang;
    syncLangTabs(currentLang);
    fileNameEl.textContent = LANGS[currentLang].file;
    langNoteEl.textContent = LANGS[currentLang].note;
    packageSelectEl.hidden = currentLang !== 'python';
    if (pythonPkgInputEl) pythonPkgInputEl.hidden = currentLang !== 'python';
    fillExamples(currentLang);
    editor.value = String(handoff.code || '');
    exampleSelect.value = '';
    clearOutput();
    if (handoff.problemTitle) {
      setStatus('Loaded: ' + handoff.problemTitle, 'ok');
      langNoteEl.textContent = (LANGS[currentLang].note || '') + '  Problem: ' + handoff.problemTitle;
    }
  } else if (location.hash.length > 1) {
    if (!decodeState(location.hash.slice(1))) {
      loadExample(currentLang, 'hello');
      langNoticeText = 'This shared link could not be read, so the default example is shown.';
    }
  } else {
    loadExample(currentLang, 'hello');
  }
  refreshEditorChrome();
  document.title = 'CODE SQUARED — ' + LANGS[currentLang].label;
  if (langNoticeEl) {
    if (!langNoticeText) {
      langNoticeEl.hidden = true;
      langNoticeEl.textContent = '';
    } else {
      langNoticeEl.textContent = langNoticeText;
      langNoticeEl.hidden = false;
    }
  }
  setStatus('Ready', 'ok');

  /* Expose helpers for the extra-runtime scripts (loaded after app.js). */
  window.CS_APP = {
    setStatus: setStatus,
    setProgress: setProgress,
    setRuntimeState: setRuntimeState,
    paintRuntimeBadge: paintRuntimeBadge,
    makeVisualCard: makeVisualCard,
    appendOutput: appendOutput,
    clearVisuals: clearVisuals,
    runtimeState: runtimeState,
    currentLang: function () { return currentLang; },
    stopActiveWorker: stopActiveWorker
  };
})();
