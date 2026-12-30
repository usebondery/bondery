export function assertDevStackReady(): Promise<{
  apiUrl: string;
  cookieDomain: string;
  webappUrl: string;
}>;
