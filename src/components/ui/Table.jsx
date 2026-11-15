import DataTable from "./DataTable";
import { Empty, Spinner } from "./Primitives";
import { useState } from "react";

export default function Table({ columns, data, loading, emptyState, onRowSelect, onAction, selectable, multiSelectable, className, ...rest }) {
  // Render empty state if no data
  if (loading && !data.length) {
    return emptyState || <Empty icon={<Spinner />} title="Loading" description="Loading data..." />;
  }

  if (!data || data.length === 0) {
    return emptyState || (
      <DataTable label="results table">
        <table>
          <tbody>
            <tr>
              <td colSpan={columns.length} className="text-center py-8 text-muted-foreground">
                No results found
              </td>
            </tr>
          </tbody>
        </table>
      </DataTable>
    );
  }

  return (
    <DataTable label="results table" className={className}>
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} style={{ width: column.width }}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIndex) => {
            const rowId = row.id || row.student_id || rowIndex;
            const handleClick = () => {
              if (onRowSelect) {
                onRowSelect(typeof rowId === "number" ? rowId : parseInt(String(rowId), 10));
              }
            };

            const isSelected = selectable && false;

            return (
              <tr
                key={rowIndex}
                onClick={handleClick}
                className={isSelected ? "bg-primary-600/20" : ""}
                style={{ cursor: "pointer" }}
              >
                {columns.map((column) => {
                  const value = row[column.key];
                  const displayValue = value !== undefined && value !== null ? String(value) : "—";

                  // Special handling for grade and status columns
                  if (column.key === "grade") {
                    return (
                      <td key={column.key} className="align-middle">
                        <span
                          className={
                            value && value.toLowerCase() === "a"
                              ? "bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded"
                              : "bg-blue-100 text-blue-800 text-xs font-medium px-2 py-1 rounded"
                          }
                        >
                          {displayValue}
                        </span>
                      </td>
                    );
                  }

                  if (column.key === "workflow_status") {
                    return (
                      <td key={column.key} className="align-middle">
                        <span
                          className={
                            value === "published"
                              ? "bg-green-100 text-green-800 text-xs font-medium px-2 py-1 rounded"
                              : "bg-red-100 text-red-800 text-xs font-medium px-2 py-1 rounded"
                          }
                        >
                          {displayValue}
                        </span>
                      </td>
                    );
                  }

                  if (column.key === "action") {
                    return (
                      <td key={column.key} className="align-middle">
                        <span className="text-medium">
                          {onAction
                            ? // View action button
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAction(row, "view");
                                }}
                                className="hover:text-primary font-medium underline cursor-pointer"
                                title="View Details"
                              >
                                View
                              </button>
                            : displayValue}
                        </span>
                      </td>
                    );
                  }

                  return <td key={column.key} className="align-middle">{displayValue}</td>;
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </DataTable>
  );
}