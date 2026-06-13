/** A request for a slice of a collection. */
export interface Pagination {
  limit: number;
  offset: number;
}

/** A slice of a collection together with the total count for the whole set. */
export interface Page<T> {
  items: T[];
  total: number;
}
