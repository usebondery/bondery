export interface IconConfig {
  format: "png" | "ico" | "svg" | "bimi";
  /** Fill the corners, for a phone that cuts the icon to its own shape. Only for `png`. */
  isSquare?: boolean;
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
