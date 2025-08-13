import { extractTextFromPdf, validatePdfFile } from "./pdf-extractor";
import { createSummarizer } from "./chrome-summarizer";
import {
  PdfSummarizerOptions,
  PdfSummarizerResult,
  PdfSummarizerStreamResult,
  PdfSummarizerError,
} from "./types";

// Default configuration
const DEFAULT_OPTIONS: Required<PdfSummarizerOptions> = {
  type: "key-points",
  format: "markdown",
  length: "medium",
  context: "",
  sharedContext: "",
  enableStreaming: false,
  maxFileSize: 10 * 1024 * 1024, // 10MB
  minTextLength: 100,
};

/**
 * Summarizes a PDF file using Chrome's built-in AI Summarizer API
 *
 * This function extracts text from the provided PDF file and generates an AI summary
 * using Chrome's on-device Summarizer model. It requires Chrome 138+ with experimental
 * flags enabled and user activation (must be called from a user gesture).
 *
 * @param file - The PDF file to summarize
 * @param options - Optional configuration for the summarization process
 * @returns Promise resolving to the summarization result
 *
 * @throws PdfSummarizerError with specific error codes:
 * - NO_FILE: No file provided
 * - INVALID_FILE_TYPE: File is not a PDF
 * - FILE_TOO_LARGE: File exceeds maximum size limit
 * - EMPTY_FILE: PDF file is empty
 * - EXTRACTION_FAILED: Failed to extract text from PDF
 * - INSUFFICIENT_TEXT: PDF doesn't contain enough text
 * - API_NOT_SUPPORTED: Chrome Summarizer API not available
 * - USER_ACTIVATION_REQUIRED: Function not called from user gesture
 * - MODEL_UNAVAILABLE: AI model not available on device
 * - SUMMARIZER_CREATION_FAILED: Failed to create summarizer instance
 * - SUMMARIZATION_FAILED: Failed to generate summary
 *
 * @example
 * ```
 * import { summarizePdf } from 'nano-ai-pdf';
 *
 * // Basic usage
 * const result = await summarizePdf(pdfFile);
 * console.log(result.summary);
 *
 * // With custom options
 * const result = await summarizePdf(pdfFile, {
 *   type: 'tldr',
 *   format: 'plain-text',
 *   length: 'short',
 *   context: 'This is a technical document'
 * });
 * ```
 */
export async function summarizePdf(
  file: File,
  options: Partial<PdfSummarizerOptions> = {},
): Promise<PdfSummarizerResult> {
  const startTime = Date.now();
  const config = { ...DEFAULT_OPTIONS, ...options };

  console.log("🚀 Starting PDF summarization process...");
  console.log("📋 Configuration:", JSON.stringify(config, null, 2));

  try {
    // Step 1: Validate the PDF file
    validatePdfFile(file, config.maxFileSize);

    // Step 2: Extract text from PDF
    const extractedText = await extractTextFromPdf(file, config.minTextLength);

    // Step 3: Create summarizer instance
    const summarizer = await createSummarizer(config);

    // Step 4: Generate summary
    console.log("✨ Generating AI summary...");
    const summaryOptions = config.context ? { context: config.context } : {};
    const summary = await summarizer.summarize(extractedText, summaryOptions);

    // Step 5: Cleanup and calculate metrics
    summarizer.destroy();
    console.log("🗑️ Summarizer instance destroyed");

    const processingTime = Date.now() - startTime;
    const compressionRatio = Math.round(
      (1 - summary.length / extractedText.length) * 100,
    );

    const result: PdfSummarizerResult = {
      summary,
      originalText: extractedText,
      originalLength: extractedText.length,
      summaryLength: summary.length,
      compressionRatio,
      processingTime,
      config,
    };

    console.log("✅ PDF summarization completed successfully");
    console.log(`📊 Processing time: ${processingTime}ms`);
    console.log(`📊 Original text: ${extractedText.length} characters`);
    console.log(`📊 Summary: ${summary.length} characters`);
    console.log(`📊 Compression ratio: ${compressionRatio}%`);

    return result;
  } catch (error) {
    const processingTime = Date.now() - startTime;
    console.error(`❌ PDF summarization failed after ${processingTime}ms`);

    if (error instanceof PdfSummarizerError) {
      throw error;
    }

    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    throw new PdfSummarizerError(
      `PDF summarization failed: ${errorMessage}`,
      "SUMMARIZATION_FAILED",
    );
  }
}

/**
 * Summarizes a PDF file with streaming output using Chrome's built-in AI
 *
 * Similar to summarizePdf but returns an async iterable for real-time summary generation.
 * Useful for showing progress to users as the summary is being generated.
 *
 * @param file - The PDF file to summarize
 * @param options - Optional configuration for the summarization process
 * @returns Promise resolving to streaming summarization result
 *
 * @example
 * ```
 * import { summarizePdfStreaming } from 'nano-ai-pdf';
 *
 * const result = await summarizePdfStreaming(pdfFile);
 *
 * for await (const chunk of result.summaryStream) {
 *   console.log('Summary chunk:', chunk);
 * }
 * ```
 */
export async function summarizePdfStreaming(
  file: File,
  options: Partial<PdfSummarizerOptions> = {},
): Promise<PdfSummarizerStreamResult> {
  const startTime = Date.now();
  const config = { ...DEFAULT_OPTIONS, ...options, enableStreaming: true };

  console.log("🚀 Starting PDF summarization with streaming...");
  console.log("📋 Configuration:", JSON.stringify(config, null, 2));

  try {
    // Step 1: Validate the PDF file
    validatePdfFile(file, config.maxFileSize);

    // Step 2: Extract text from PDF
    const extractedText = await extractTextFromPdf(file, config.minTextLength);

    // Step 3: Create summarizer instance
    const summarizer = await createSummarizer(config);

    // Step 4: Create streaming summary
    console.log("✨ Starting streaming AI summary generation...");
    const summaryOptions = config.context ? { context: config.context } : {};
    const summaryStream = summarizer.summarizeStreaming(
      extractedText,
      summaryOptions,
    );

    const processingTime = Date.now() - startTime;

    // Note: We don't destroy the summarizer here as it's needed for streaming
    // The caller should handle cleanup after consuming the stream

    const result: PdfSummarizerStreamResult = {
      summaryStream: (async function* () {
        let fullSummary = "";
        try {
          for await (const chunk of summaryStream) {
            fullSummary += chunk;
            yield chunk;
          }
          console.log(
            `✅ Streaming summary completed: ${fullSummary.length} characters`,
          );
        } finally {
          summarizer.destroy();
          console.log("🗑️ Summarizer instance destroyed after streaming");
        }
      })(),
      originalText: extractedText,
      originalLength: extractedText.length,
      summaryLength: 0, // Will be updated as streaming progresses
      compressionRatio: 0, // Will be calculated after streaming completes
      processingTime,
      config,
    };

    console.log("✅ PDF streaming summarization setup completed");
    console.log(`📊 Setup time: ${processingTime}ms`);

    return result;
  } catch (error) {
    const processingTime = Date.now() - startTime;
    console.error(
      `❌ PDF streaming summarization failed after ${processingTime}ms`,
    );

    if (error instanceof PdfSummarizerError) {
      throw error;
    }

    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";
    throw new PdfSummarizerError(
      `PDF streaming summarization failed: ${errorMessage}`,
      "STREAMING_SUMMARIZATION_FAILED",
    );
  }
}

// Export types and error class
export * from "./types";
export {
  checkModelAvailability,
  isSummarizerSupported,
  getDownloadProgress,
  onDownloadProgressUpdate,
} from "./chrome-summarizer";

// Default export
export default summarizePdf;
