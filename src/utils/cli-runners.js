// The CLI providers. The code lives in ./cli/, and this is what the rest of the app uses.
const {
    CLI_INSTALL_HINTS,
    isSafeCustomPath,
    isAgyBinary,
    getNvmBinDirs,
    getNodeBesideEnv,
    resolveCliBinary,
    parseNpmCmdShim,
    quoteCmdArg,
    resolveSpawnSpec,
} = require('./cli/binaries');
const { buildCliEnv, CliExecutionError } = require('./cli/processes');
const { checkCliStatus, checkAllCliStatuses } = require('./cli/status');
const { classifyCliError, parseClaudeStreamLine, parseGeminiStreamLine, normalizeAgyModel, parseAgyStreamLine } = require('./cli/output');
const { VALID_CLAUDE_EFFORTS, normalizeClaudeEffort, ClaudeCliRunner } = require('./cli/claude-runner');
const { GeminiCliRunner } = require('./cli/gemini-runner');
const { AgyCliRunner, parseAgyModelsOutput, listAgyModels, createGoogleCliRunner } = require('./cli/agy-runner');
const { buildCliSetupScript, buildCliSetupLaunchSpec, launchCliSetup } = require('./cli/setup');

module.exports = {
    CLI_INSTALL_HINTS,
    VALID_CLAUDE_EFFORTS,
    CliExecutionError,
    ClaudeCliRunner,
    GeminiCliRunner,
    AgyCliRunner,
    createGoogleCliRunner,
    isAgyBinary,
    normalizeAgyModel,
    normalizeClaudeEffort,
    parseAgyModelsOutput,
    listAgyModels,
    isSafeCustomPath,
    resolveCliBinary,
    resolveSpawnSpec,
    getNvmBinDirs,
    getNodeBesideEnv,
    quoteCmdArg,
    parseNpmCmdShim,
    buildCliEnv,
    checkCliStatus,
    checkAllCliStatuses,
    classifyCliError,
    parseClaudeStreamLine,
    parseGeminiStreamLine,
    parseAgyStreamLine,
    buildCliSetupScript,
    buildCliSetupLaunchSpec,
    launchCliSetup,
};
