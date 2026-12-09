export type Theme = "light" | "dark";

export const THEME_KEY = "fotonote:theme";

// Sayfa boyanmadan önce çalışır; kayıtlı tercih yoksa sistem temasını kullanır.
export const themeScript = `try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}`;
