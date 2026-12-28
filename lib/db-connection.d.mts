export function connectionFor(connectionString: string): {
  connectionString: string
  ssl?: { ca: string }
}
