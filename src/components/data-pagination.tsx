import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export const getClampedPage = (page: number, totalPages: number): number => {
  const effectiveTotalPages = Math.max(totalPages || 0, 0);
  return effectiveTotalPages > 0 ? Math.min(Math.max(1, page), effectiveTotalPages) : 1;
};

interface Props {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export const DataPagination = ({ page, totalPages, onPageChange }: Props) => {
  const effectiveTotalPages = Math.max(totalPages || 0, 0);

  useEffect(() => {
    if (effectiveTotalPages > 0 && page > effectiveTotalPages) {
      onPageChange(effectiveTotalPages);
    } else if (page < 1) {
      onPageChange(1);
    }
  }, [page, effectiveTotalPages, onPageChange]);

  const clampedDisplayPage = getClampedPage(page, totalPages);

  return (
    <div className="flex items-center justify-between">
      <div className="flex-1 text-sm text-muted-foreground">
        Page {clampedDisplayPage} of {effectiveTotalPages || 1}
      </div>
      <div className="flex items-center justify-end space-x-2 py-4">
        <Button
          disabled={clampedDisplayPage <= 1}
          variant="outline"
          size="sm"
          onClick={() => {
            onPageChange(Math.max(1, clampedDisplayPage - 1));
          }}
        >
          Previous
        </Button>
        <Button
          disabled={clampedDisplayPage >= effectiveTotalPages || effectiveTotalPages === 0}
          variant="outline"
          size="sm"
          onClick={() => {
            onPageChange(Math.min(effectiveTotalPages, clampedDisplayPage + 1));
          }}
        >
          Next
        </Button>
      </div>
    </div>
  );
};
