// Docusaurus loads these components before registering aliases and custom grammars.
exports.additionalLanguages = [
  'bash', 'powershell', 'ini', 'nginx', 'toml', 'vim', 'dns-zone-file',
  'batch', 'properties', 'ignore',
];

exports.includeCommon = function includeCommon({languages}) {
  languages.cmd = languages.batch;
  languages.dotenv = languages.properties;
  languages.vue = languages.markup; // Template markup only.

  // Corefile directives and blocks, distinct from DNS zone records.
  languages.coredns = {
    comment: /#.*/,
    keyword: /^\s*(?:hosts|file|forward|cache|log|errors|ttl|fallthrough|reload|health|ready|bind)\b/m,
    variable: /<[^<>\s]+>|\{\$[\w]+\}/,
    number: /\b\d+(?:\.\d+)*\b/,
    punctuation: /[{}]/,
  };
};
