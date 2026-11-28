export function Loading() {
  return (
    <div className="flex items-center justify-center p-6">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-gray-300 border-t-blue-600" />
      <span className="ml-3 text-sm font-medium text-gray-700">
        Cargando...
      </span>
    </div>
  );
}

export default Loading;