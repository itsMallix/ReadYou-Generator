/* READYOU — static data: skills, language mapping, socials, presets */
(function (global) {
  'use strict';

  // [skillicons.dev id, label]
  const SKILLS = [
    ['js', 'JavaScript'], ['ts', 'TypeScript'], ['py', 'Python'], ['java', 'Java'], ['kotlin', 'Kotlin'],
    ['c', 'C'], ['cpp', 'C++'], ['cs', 'C#'], ['go', 'Go'], ['rust', 'Rust'], ['php', 'PHP'], ['ruby', 'Ruby'],
    ['dart', 'Dart'], ['swift', 'Swift'], ['lua', 'Lua'], ['bash', 'Bash'], ['zig', 'Zig'], ['haskell', 'Haskell'],
    ['elixir', 'Elixir'], ['scala', 'Scala'], ['r', 'R'], ['perl', 'Perl'], ['clojure', 'Clojure'], ['ocaml', 'OCaml'],
    ['nim', 'Nim'], ['crystal', 'Crystal'], ['v', 'V'], ['vala', 'Vala'], ['solidity', 'Solidity'], ['powershell', 'PowerShell'],
    ['html', 'HTML'], ['css', 'CSS'], ['sass', 'Sass'], ['tailwind', 'Tailwind'], ['bootstrap', 'Bootstrap'],
    ['materialui', 'Material UI'], ['react', 'React'], ['nextjs', 'Next.js'], ['vue', 'Vue'], ['nuxtjs', 'Nuxt'],
    ['svelte', 'Svelte'], ['angular', 'Angular'], ['astro', 'Astro'], ['solidjs', 'Solid'], ['htmx', 'htmx'],
    ['threejs', 'Three.js'], ['nodejs', 'Node.js'], ['deno', 'Deno'], ['bun', 'Bun'], ['express', 'Express'],
    ['nestjs', 'NestJS'], ['django', 'Django'], ['flask', 'Flask'], ['fastapi', 'FastAPI'], ['laravel', 'Laravel'],
    ['rails', 'Rails'], ['spring', 'Spring'], ['dotnet', '.NET'], ['flutter', 'Flutter'], ['androidstudio', 'Android Studio'],
    ['electron', 'Electron'], ['tauri', 'Tauri'], ['qt', 'Qt / QML'], ['gtk', 'GTK'], ['graphql', 'GraphQL'],
    ['prisma', 'Prisma'], ['mongodb', 'MongoDB'], ['mysql', 'MySQL'], ['postgres', 'PostgreSQL'], ['redis', 'Redis'],
    ['sqlite', 'SQLite'], ['supabase', 'Supabase'], ['firebase', 'Firebase'], ['appwrite', 'Appwrite'],
    ['docker', 'Docker'], ['kubernetes', 'Kubernetes'], ['nginx', 'Nginx'], ['aws', 'AWS'], ['gcp', 'Google Cloud'],
    ['azure', 'Azure'], ['cloudflare', 'Cloudflare'], ['vercel', 'Vercel'], ['netlify', 'Netlify'], ['terraform', 'Terraform'],
    ['ansible', 'Ansible'], ['githubactions', 'GitHub Actions'], ['git', 'Git'], ['github', 'GitHub'], ['gitlab', 'GitLab'],
    ['linux', 'Linux'], ['arch', 'Arch Linux'], ['hyprland', 'Hyprland'], ['ubuntu', 'Ubuntu'], ['debian', 'Debian'], ['nix', 'Nix'],
    ['kali', 'Kali'], ['redhat', 'Red Hat'], ['windows', 'Windows'], ['apple', 'Apple'], ['raspberrypi', 'Raspberry Pi'],
    ['arduino', 'Arduino'], ['neovim', 'Neovim'], ['vim', 'Vim'], ['vscode', 'VS Code'], ['idea', 'IntelliJ'],
    ['emacs', 'Emacs'], ['figma', 'Figma'], ['blender', 'Blender'], ['ps', 'Photoshop'], ['ai', 'Illustrator'],
    ['unity', 'Unity'], ['godot', 'Godot'], ['unreal', 'Unreal'], ['tensorflow', 'TensorFlow'], ['pytorch', 'PyTorch'],
    ['sklearn', 'scikit-learn'], ['opencv', 'OpenCV'], ['vite', 'Vite'], ['webpack', 'Webpack'], ['jest', 'Jest'],
    ['vitest', 'Vitest'], ['npm', 'npm'], ['pnpm', 'pnpm'], ['yarn', 'Yarn'], ['postman', 'Postman'], ['latex', 'LaTeX'],
    ['md', 'Markdown'], ['obsidian', 'Obsidian'], ['notion', 'Notion'], ['discord', 'Discord'], ['wasm', 'WebAssembly'],
    ['regex', 'Regex'],
  ];

  // GitHub linguist language -> skillicons id
  const LANG_MAP = {
    'JavaScript': 'js', 'TypeScript': 'ts', 'Python': 'py', 'Jupyter Notebook': 'py', 'Java': 'java', 'Kotlin': 'kotlin',
    'C': 'c', 'C++': 'cpp', 'C#': 'cs', 'Go': 'go', 'Rust': 'rust', 'PHP': 'php', 'Blade': 'laravel', 'Ruby': 'ruby',
    'Dart': 'dart', 'Swift': 'swift', 'Lua': 'lua', 'Shell': 'bash', 'Zig': 'zig', 'Haskell': 'haskell', 'Elixir': 'elixir',
    'Scala': 'scala', 'R': 'r', 'HTML': 'html', 'CSS': 'css', 'SCSS': 'sass', 'Sass': 'sass', 'Vue': 'vue',
    'Svelte': 'svelte', 'Astro': 'astro', 'Nix': 'nix', 'QML': 'qt', 'Vim Script': 'vim', 'Vim script': 'vim',
    'Emacs Lisp': 'emacs', 'Dockerfile': 'docker', 'PowerShell': 'powershell', 'Perl': 'perl', 'Clojure': 'clojure',
    'OCaml': 'ocaml', 'Nim': 'nim', 'Crystal': 'crystal', 'V': 'v', 'Vala': 'vala', 'Solidity': 'solidity',
    'TeX': 'latex', 'GDScript': 'godot', 'HCL': 'terraform', 'MDX': 'md', 'Markdown': 'md', 'Objective-C': 'apple',
  };

  // Social links. `url` uses {v} as the handle placeholder.
  const SOCIALS = [
    { key: 'website', label: 'Website', icon: 'language', logo: 'googlechrome', color: '4285F4', url: 'https://{v}', ph: 'example.dev' },
    { key: 'email', label: 'Email', icon: 'mail', logo: 'gmail', color: 'EA4335', url: 'mailto:{v}', ph: 'you@mail.com' },
    { key: 'x', label: 'X', icon: 'alternate_email', logo: 'x', color: '000000', url: 'https://x.com/{v}', ph: 'handle' },
    { key: 'linkedin', label: 'LinkedIn', icon: 'work', logo: 'linkedin', color: '0A66C2', url: 'https://www.linkedin.com/in/{v}', ph: 'profile-id' },
    { key: 'instagram', label: 'Instagram', icon: 'photo_camera', logo: 'instagram', color: 'E4405F', url: 'https://instagram.com/{v}', ph: 'handle' },
    { key: 'youtube', label: 'YouTube', icon: 'smart_display', logo: 'youtube', color: 'FF0000', url: 'https://youtube.com/@{v}', ph: 'channel' },
    { key: 'discord', label: 'Discord', icon: 'forum', logo: 'discord', color: '5865F2', url: 'https://discord.gg/{v}', ph: 'invite code / URL' },
    { key: 'telegram', label: 'Telegram', icon: 'send', logo: 'telegram', color: '26A5E4', url: 'https://t.me/{v}', ph: 'username' },
    { key: 'devto', label: 'dev.to', icon: 'article', logo: 'devdotto', color: '0A0A0A', url: 'https://dev.to/{v}', ph: 'username' },
    { key: 'medium', label: 'Medium', icon: 'edit_note', logo: 'medium', color: '000000', url: 'https://medium.com/@{v}', ph: 'username' },
    { key: 'kofi', label: 'Ko-fi', icon: 'local_cafe', logo: 'kofi', color: 'FF5E5B', url: 'https://ko-fi.com/{v}', ph: 'username' },
    { key: 'saweria', label: 'Saweria', icon: 'volunteer_activism', logo: '', color: 'FAAE2B', url: 'https://saweria.co/{v}', ph: 'username' },
  ];

  // Seed presets (Teal, Sage, Terracotta, Warm Sand/Duo first, then classic picks)
  const SWATCHES = ['#36B5C5', '#5B9A59', '#D97757', '#C4A478', '#7C5CBF', '#4A6BD6', '#C0A000', '#D64545', '#C2185B', '#5D7C8A'];

  // Official Simple Icons slugs for skill IDs (used to fetch monochrome logos)
  const SIMPLE_SLUG = {
    js: 'javascript', ts: 'typescript', py: 'python', java: 'openjdk', kotlin: 'kotlin',
    c: 'c', cpp: 'cplusplus', cs: 'csharp', go: 'go', rust: 'rust', php: 'php', ruby: 'ruby',
    dart: 'dart', swift: 'swift', lua: 'lua', bash: 'gnubash', zig: 'zig', haskell: 'haskell',
    elixir: 'elixir', scala: 'scala', r: 'r', perl: 'perl', clojure: 'clojure', ocaml: 'ocaml',
    nim: 'nim', crystal: 'crystal', v: 'v', vala: 'vala', solidity: 'solidity', powershell: 'powershell',
    html: 'html5', css: 'css', sass: 'sass', tailwind: 'tailwindcss', bootstrap: 'bootstrap',
    materialui: 'mui', react: 'react', nextjs: 'nextdotjs', vue: 'vuedotjs', nuxtjs: 'nuxt',
    svelte: 'svelte', angular: 'angular', astro: 'astro', solidjs: 'solid', htmx: 'htmx',
    threejs: 'threedotjs', nodejs: 'nodedotjs', deno: 'deno', bun: 'bun', express: 'express',
    nestjs: 'nestjs', django: 'django', flask: 'flask', fastapi: 'fastapi', laravel: 'laravel',
    rails: 'rubyonrails', spring: 'spring', dotnet: 'dotnet', flutter: 'flutter', androidstudio: 'androidstudio',
    electron: 'electron', tauri: 'tauri', qt: 'qt', gtk: 'gtk', graphql: 'graphql',
    prisma: 'prisma', mongodb: 'mongodb', mysql: 'mysql', postgres: 'postgresql', redis: 'redis',
    sqlite: 'sqlite', supabase: 'supabase', firebase: 'firebase', appwrite: 'appwrite',
    docker: 'docker', kubernetes: 'kubernetes', nginx: 'nginx', aws: 'amazonaws', gcp: 'googlecloud',
    azure: 'microsoftazure', cloudflare: 'cloudflare', vercel: 'vercel', netlify: 'netlify', terraform: 'terraform',
    ansible: 'ansible', githubactions: 'githubactions', git: 'git', github: 'github', gitlab: 'gitlab',
    linux: 'linux', arch: 'archlinux', ubuntu: 'ubuntu', debian: 'debian', nix: 'nixos',
    kali: 'kalilinux', redhat: 'redhat', windows: 'windows', apple: 'apple', raspberrypi: 'raspberrypi',
    arduino: 'arduino', neovim: 'neovim', vim: 'vim', vscode: 'visualstudiocode', idea: 'intellijidea',
    emacs: 'gnuemacs', figma: 'figma', blender: 'blender', ps: 'adobephotoshop', ai: 'adobeillustrator',
    unity: 'unity', godot: 'godotengine', unreal: 'unrealengine', tensorflow: 'tensorflow', pytorch: 'pytorch',
    sklearn: 'scikitlearn', opencv: 'opencv', vite: 'vite', webpack: 'webpack', jest: 'jest',
    vitest: 'vitest', npm: 'npm', pnpm: 'pnpm', yarn: 'yarn', postman: 'postman', latex: 'latex',
    md: 'markdown', obsidian: 'obsidian', notion: 'notion', discord: 'discord', wasm: 'webassembly',
    hyprland: 'hyprland',
  };

  // M3 Expressive shape list shared between SVG renderer and UI pickers
  const SHAPES_META = [
    ['cookie', 'Cookie'], ['hexagon', 'Hexagon'], ['clover', 'Clover'], ['flower', 'Flower'],
    ['burst', 'Sunburst'], ['softburst', 'Soft burst'], ['star4', '4-point star'], ['shield', 'Shield'],
    ['leaf', 'Leaf'], ['droplet', 'Droplet'], ['bun', 'Bun'],
    ['pentagon', 'Pentagon'], ['octagon', 'Octagon'], ['squircle', 'Squircle'],
    ['circle', 'Circle'], ['arch', 'Arch'], ['gem', 'Gem'], ['pill', 'Pill'],
  ];

  // Rank & side widget design variants
  const RANK_STYLES = [
    ['dial', 'Clock', 'schedule'],
    ['arc', 'Gauge', 'speed'],
    ['liquid', 'Liquid', 'water_drop'],
    ['impulse', 'Impulse', 'terminal'],
    ['capsule', 'Pixel Pill', 'wb_sunny'],
    ['matrix', 'Matrix', 'blur_circular'],
    ['crest', 'Crest', 'workspace_premium'],
  ];

  const BANNERS = ['waving', 'wave', 'egg', 'shark', 'slice', 'rect', 'soft', 'rounded', 'cylinder', 'venom'];

  // Card theme presets -> per-service theme names
  const CARD_THEMES = {
    material: { label: 'Material You (dynamic)' },
    default: { label: 'GitHub default', grs: 'default', streak: 'default', graph: 'github-compact', trophy: 'flat' },
    tokyonight: { label: 'Tokyo Night', grs: 'tokyonight', streak: 'tokyonight', graph: 'tokyo-night', trophy: 'tokyonight' },
    dracula: { label: 'Dracula', grs: 'dracula', streak: 'dracula', graph: 'dracula', trophy: 'dracula' },
    radical: { label: 'Radical', grs: 'radical', streak: 'radical', graph: 'redical', trophy: 'radical' },
    gruvbox: { label: 'Gruvbox', grs: 'gruvbox', streak: 'gruvbox', graph: 'gruvbox', trophy: 'gruvbox' },
  };

  const api = { SKILLS, LANG_MAP, SIMPLE_SLUG, SHAPES_META, RANK_STYLES, SOCIALS, SWATCHES, BANNERS, CARD_THEMES };
  global.RY_DATA = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
