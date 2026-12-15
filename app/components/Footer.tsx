const REPO_URL = "https://github.com/ilguciems/rechnung-app";

export default function Footer() {
  return (
    <footer className="border-t border-gray-200 px-4 py-3 text-center text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
      <a
        href={REPO_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-gray-700 hover:underline dark:hover:text-gray-200"
      >
        Powered by Xeradea
      </a>
    </footer>
  );
}
