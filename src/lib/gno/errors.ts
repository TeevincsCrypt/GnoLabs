/**
 * Reference meanings of the error types registered by tm2/pkg/std and
 * gno.land/pkg/sdk/vm (package.go). These are fixed descriptions of what an
 * error type means, not analysis of a specific transaction.
 */
export const ERROR_REFERENCE: Record<string, { title: string; meaning: string; typicalFix: string }> = {
  "/std.OutOfGasError": {
    title: "Out of gas",
    meaning: "Execution used more gas than the transaction's gas-wanted limit.",
    typicalFix: "Raise gas-wanted (and the fee accordingly), or reduce the work done per call.",
  },
  "/std.InsufficientFeeError": {
    title: "Insufficient fee",
    meaning: "The fee is below the network's current minimum gas price for the gas requested.",
    typicalFix: "Query auth/gasprice and set gas-fee to at least gas-wanted × price ÷ gas.",
  },
  "/std.InsufficientFundsError": {
    title: "Insufficient funds",
    meaning: "The account cannot pay the fee, the coins sent, or the storage deposit.",
    typicalFix: "Fund the account (testnet faucet) or lower the coins sent / max deposit.",
  },
  "/std.InsufficientCoinsError": {
    title: "Insufficient coins",
    meaning: "A coin transfer asked for more than the sender holds.",
    typicalFix: "Check balances before sending.",
  },
  "/std.InvalidSequenceError": {
    title: "Invalid sequence",
    meaning: "The signature's account sequence does not match the chain (a previous tx was not yet included, or was replayed).",
    typicalFix: "Wait for pending transactions, refresh the account sequence, and sign again.",
  },
  "/std.UnauthorizedError": {
    title: "Unauthorized",
    meaning: "Signature verification or an authorization check in the chain's ante handler failed.",
    typicalFix: "Sign with the account named in the message and the correct chain ID.",
  },
  "/std.TxDecodeError": { title: "Undecodable transaction", meaning: "The node could not decode the transaction bytes.", typicalFix: "Rebuild the transaction with a compatible client." },
  "/std.InvalidAddressError": { title: "Invalid address", meaning: "An address in the transaction is malformed.", typicalFix: "Use a bech32 g1… address." },
  "/std.UnknownAddressError": { title: "Unknown address", meaning: "The account does not exist on chain yet (never received coins).", typicalFix: "Fund the address first." },
  "/std.InvalidCoinsError": { title: "Invalid coins", meaning: "A coin amount or denomination is malformed.", typicalFix: "Use amounts like 1000000ugnot." },
  "/std.InvalidGasWantedError": { title: "Invalid gas wanted", meaning: "gas-wanted is zero, negative or above the block limit.", typicalFix: "Use a positive gas-wanted below the block gas limit." },
  "/std.MemoTooLargeError": { title: "Memo too large", meaning: "The memo exceeds the allowed size.", typicalFix: "Shorten the memo." },
  "/std.RestrictedTransferError": { title: "Restricted transfer", meaning: "Coin transfers are locked for this denomination or account on this network.", typicalFix: "Transfers may be locked by governance (e.g. mainnet at launch)." },
  "/vm.InvalidPkgPathError": { title: "Invalid or unknown package path", meaning: "The package path is malformed or nothing is deployed there.", typicalFix: "Check the path; use GnoLens to confirm the realm exists on this network." },
  "/vm.PkgExistError": { title: "Package already exists", meaning: "A package is already deployed at this path; public packages are immutable.", typicalFix: "Deploy under a new path (e.g. add a version suffix)." },
  "/vm.TypeCheckError": { title: "Type check failed", meaning: "The submitted Gno code does not type-check on chain.", typicalFix: "Run gno lint locally with the same toolchain version and fix the reported errors." },
  "/vm.UnauthorizedUserError": { title: "Namespace not authorized", meaning: "The signer is not allowed to deploy under this namespace.", typicalFix: "Deploy under gno.land/r/<your-address>/… or a namespace you own." },
  "/vm.InvalidPackageError": { title: "Invalid package", meaning: "The package is malformed, unavailable, or violates package rules.", typicalFix: "Check gnomod.toml, the package name and the file set." },
  "/vm.InvalidFileError": { title: "Invalid file", meaning: "A file name or file content is not allowed in a package.", typicalFix: "Only .gno, .toml, .md and LICENSE files are accepted." },
  "/vm.InvalidExprError": { title: "Invalid expression", meaning: "A query or call expression could not be parsed.", typicalFix: "Check the function name and arguments." },
  "/vm.NoRenderDeclError": { title: "No Render function", meaning: "The realm does not declare Render(path string) string.", typicalFix: "Add a Render function to give the realm a page." },
  "/vm.UnobservedSendError": { title: "Coins sent but never observed", meaning: "Coins were attached to a call, but no executing code read the send envelope, so the chain refused to strand them.", typicalFix: "Do not attach coins to functions that do not accept payment." },
  "/vm.UnspendableSendError": { title: "Coins sent to a pure package", meaning: "Coins were attached to the deployment of a /p/ package, which can never spend them.", typicalFix: "Deploy without -send." },
  "/abci.StringError": { title: "Error raised during execution", meaning: "The message failed while executing; for VM calls this is usually a panic in Gno code, whose message is shown verbatim.", typicalFix: "Read the panic message and the Gno stack frames to find the failing line." },
};
