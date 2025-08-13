import {
  ChromeSummarizer,
  ChromeSummarizerFactory,
  ModelAvailability,
  PdfSummarizerError,
  PdfSummarizerOptions,
} from "./types";

/**
 * Store the most recent download progress percentage.
 */
let currentDownloadProgress = 0;

/**
 * Optional user-provided callback for progress updates.
 */
let progressCallback: ((progress: number) => void) | null = null;

/**
 * Allows consumer to get the latest download progress value.
 */
export function getDownloadProgress(): number {
  return currentDownloadProgress;
}

/**
 * Allows consumer to set a callback function to receive real-time progress updates.
 */
export function onDownloadProgressUpdate(callback: (progress: number) => void) {
  progressCallback = callback;
}

/**
 * Checks if Chrome's built-in Summarizer API is available
 *
 * @returns boolean indicating if the API is available
 */
export function isSummarizerSupported(): boolean {
  const isSupported = typeof Summarizer !== "undefined";
  console.log(
    `🔍 Summarizer API support check: ${
      isSupported ? "✅ Supported" : "❌ Not supported"
    }`,
  );
  return isSupported;
}

/**
 * Checks the availability status of the Chrome Summarizer model
 */
export async function checkModelAvailability(): Promise<ModelAvailability> {
  console.log("🔍 Checking Chrome Summarizer model availability...");

  if (!isSummarizerSupported()) {
    console.error(
      "❌ Summarizer API is not available. Please use Chrome 138+ with experimental flags enabled.",
    );
    throw new PdfSummarizerError(
      "Summarizer API is not available. Please check your Chrome version and ensure experimental flags are enabled.",
      "API_NOT_SUPPORTED",
    );
  }

  try {
    const availability = await Summarizer.availability();

    switch (availability) {
      case "available":
        console.log("✅ Summarizer model is ready for immediate use");
        break;
      case "downloadable":
        console.log("⏳ Summarizer model needs to be downloaded on first use");
        break;
      case "downloading":
        console.log("📥 Summarizer model is currently downloading");
        break;
      case "unavailable":
        console.log("❌ Summarizer model is not available on this device");
        break;
      default:
        console.log(`⚠️ Unknown availability status: ${availability}`);
    }

    return availability;
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error(`❌ Failed to check model availability: ${errorMessage}`);

    throw new PdfSummarizerError(
      `Failed to check model availability: ${errorMessage}`,
      "AVAILABILITY_CHECK_FAILED",
    );
  }
}

/**
 * Validates user activation requirement for Chrome AI APIs
 */
export function validateUserActivation(): void {
  console.log("🔍 Checking user activation status...");

  if (!navigator.userActivation?.isActive) {
    console.error(
      "❌ User activation is required to create a summarizer session",
    );
    throw new PdfSummarizerError(
      "User activation is required. This function must be called in response to a user gesture (click, tap, keypress).",
      "USER_ACTIVATION_REQUIRED",
    );
  }

  console.log("✅ User activation detected");
}

/**
 * Creates a Chrome Summarizer instance with the specified configuration
 * and tracks download progress.
 */
export async function createSummarizer(
  options: PdfSummarizerOptions,
): Promise<ChromeSummarizer> {
  console.log("🔧 Creating Chrome Summarizer instance...");
  console.log("⚙️ Configuration:", JSON.stringify(options, null, 2));

  validateUserActivation();

  const availability = await checkModelAvailability();
  if (availability === "unavailable") {
    throw new PdfSummarizerError(
      "Summarizer model is not available on this device. Please check hardware requirements.",
      "MODEL_UNAVAILABLE",
    );
  }

  try {
    const summarizerOptions: Parameters<ChromeSummarizerFactory["create"]>[0] =
      {
        type: options.type ?? "key-points",
        format: options.format ?? "markdown",
        length: options.length ?? "medium",
        monitor: (monitor) => {
          console.log("📥 Model download monitor attached");
          monitor.addEventListener("downloadprogress", (event: any) => {
            const progress = Math.round((event.loaded / event.total) * 100);
            currentDownloadProgress = progress;
            console.log(`📥 Model download progress: ${progress}%`);

            // If a callback is registered, call it
            if (progressCallback) {
              progressCallback(progress);
            }
          });
        },
      };

    if (options.sharedContext) {
      summarizerOptions.sharedContext = options.sharedContext;
    }

    const summarizer = await Summarizer.create(summarizerOptions);
    console.log("✅ Chrome Summarizer instance created successfully");

    return summarizer;
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    console.error(`❌ Failed to create summarizer: ${errorMessage}`);

    throw new PdfSummarizerError(
      `Failed to create summarizer: ${errorMessage}`,
      "SUMMARIZER_CREATION_FAILED",
    );
  }
}
