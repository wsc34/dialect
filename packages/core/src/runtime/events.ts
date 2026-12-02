/** Events shared by the runtime's components (WBS 3.2.1, 3.3.1). */

/** Sent by a tree item that opens a page. Cancel it to handle the page yourself. */
export const PAGE_REQUEST = 'dl-page-request';

export interface PageRequestDetail {
  /** The page's id (the anchor's target, without `#`). */
  readonly id: string;
  /** The tree item that asked, so focus can return to it. */
  readonly trigger: HTMLElement;
}
