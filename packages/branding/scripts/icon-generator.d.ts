export interface IconConfig {
  format: "png" | "ico" | "svg" | "bimi";
  name: string;
  outDir: string;
  size?: number;
}

export interface GenerateIconsOptions {
  baseDir: string;
  icons: IconConfig[];
  svgPath: string;
}

export interface GenerateIconsResult {
  unchanged: number;
  written: number;
}

export declare function generateIcons(options: GenerateIconsOptions): Promise<GenerateIconsResult>;
