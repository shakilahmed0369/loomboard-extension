export interface UserProfile {
  id: number;
  name: string;
  email: string;
}

export interface AuthState {
  isAuthenticated: boolean;
  token: string | null;
  user: UserProfile | null;
  serverUrl: string;
}

export interface BoardSummary {
  id: string;
  title: string;
  color?: string | null;
  icon?: string | null;
  parent_board_id?: string | null;
  is_home?: boolean;
}

export interface QueuedClipItem {
  id: string;
  imageUrl: string;
  pageUrl: string;
  sourceDomain: string;
  alt?: string;
  width?: number;
  height?: number;
  timestamp: number;
  elementId?: string;
  boardId?: string;
  uploadStatus?: 'uploading' | 'uploaded' | 'error';
  uploadError?: string;
}

export type RuntimeMessage =
  | { type: 'GET_AUTH_STATE' }
  | { type: 'GET_BOARDS' }
  | { type: 'GET_QUEUE' }
  | { type: 'ADD_TO_QUEUE'; item: QueuedClipItem }
  | { type: 'REMOVE_FROM_QUEUE'; itemId: string }
  | { type: 'CLEAR_QUEUE' }
  | { type: 'SAVE_CLIPS'; boardId: string }
  | { type: 'SELECT_BOARD'; boardId: string }
  | { type: 'SET_SERVER_URL'; serverUrl: string }
  | { type: 'LOGIN'; email: string; password: string; serverUrl?: string }
  | { type: 'LOGOUT' }
  | { type: 'TOGGLE_SIDEBAR' }
  | { type: 'QUEUE_UPDATED'; queue: QueuedClipItem[] }
  | { type: 'AUTH_STATE_CHANGED'; auth: AuthState }
  | { type: 'BOARDS_UPDATED'; boards: BoardSummary[]; selectedBoardId: string | null };

export interface ClipApiResponse {
  elements: Array<{
    id: string;
    type: string;
    x: number;
    y: number;
    width: number;
    height: number;
    content: Record<string, unknown>;
  }>;
  board: {
    id: string;
    title: string;
  };
  count: number;
}
