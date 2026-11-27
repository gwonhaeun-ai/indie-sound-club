// 데모 모드용 firebase/app 대체 모듈
export interface FirebaseApp {
  name: string;
  options: Record<string, unknown>;
}

export function initializeApp(options: Record<string, unknown>): FirebaseApp {
  return { name: '[demo]', options };
}
