module.exports = function (source) {
    this.addContextDependency(require("node:path").resolve("blog"));
    return source;
};
