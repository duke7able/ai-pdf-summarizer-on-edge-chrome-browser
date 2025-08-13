declare const Summarizer: {
  availability(): Promise<
    "available" | "downloadable" | "downloading" | "unavailable"
  >;
  create(options?: {
    type?: "key-points" | "tldr" | "teaser" | "headline";
    format?: "markdown" | "plain-text";
    length?: "short" | "medium" | "long";
    sharedContext?: string;
    monitor?: (monitor: EventTarget) => void;
  }): Promise<{
    summarize(text: string, options?: { context?: string }): Promise<string>;
    summarizeStreaming(
      text: string,
      options?: { context?: string },
    ): AsyncIterable<string>;
    destroy(): void;
  }>;
};
