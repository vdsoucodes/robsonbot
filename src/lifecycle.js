/** Runs `cleanup` once on SIGTERM/SIGINT (docker stop, Ctrl+C), then exits. */
function onShutdown(cleanup) {
  let stopping = false;
  const stop = async (signal) => {
    if (stopping) return;
    stopping = true;
    console.log(`${signal} received, shutting down.`);
    try {
      await cleanup();
    } catch (error) {
      console.error("Error while shutting down:", error);
    }
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

/** Runs `main`, exiting with an error if it fails. */
function run(main) {
  main().catch((error) => {
    console.error("Failed to start:", error);
    process.exit(1);
  });
}

module.exports = { onShutdown, run };
