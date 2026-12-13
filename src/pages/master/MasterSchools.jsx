import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowDownUp,
  CalendarDays,
  Check,
  Eye,
  Plus,
  School,
  Search,
  X,
} from "lucide-react";
import MasterShell from "../../components/layout/MasterShell";
import { useApi } from "../../hooks/useApi";
import * as schoolsApi from "../../api/schools";
import { resolveMediaUrl } from "../../api/client";
import { Spinner, ErrorBanner, Empty, Pill } from "../../components/ui/Primitives";
import Pagination, { usePagination } from "../../components/ui/Pagination";
import PageHeader from "../../components/ui/PageHeader";
import MasterSchoolDetail from "./MasterSchoolDetail";
import MasterSchoolOnboard from "./MasterSchoolOnboard";
import styles from "./SchoolManagement.module.css";

const PAGE_SIZE = 4;
const EMPTY_SCHOOLS = [];

function createdDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
  const date = createdDate(value);
  if (!date) return "—";
  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function schoolInitials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase() || "?";
}

export default function MasterSchools({ initialAddSchoolOpen = false }) {
  const { data, loading, error, refetch } = useApi(() => schoolsApi.listSchools(), []);
  const navigate = useNavigate();
  const { schoolId } = useParams();
  const [addSchoolOpen, setAddSchoolOpen] = useState(initialAddSchoolOpen);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [sortDirection, setSortDirection] = useState("asc");

  const schools = Array.isArray(data) ? data : EMPTY_SCHOOLS;
  const summary = useMemo(() => {
    const now = Date.now();
    const monthAgo = now - 30 * 24 * 60 * 60 * 1000;
    return {
      total: schools.length,
      active: schools.filter((school) => school.status === "Active").length,
      inactive: schools.filter((school) => school.status === "Inactive").length,
      recent: schools.filter((school) => {
        const date = createdDate(school.created_at);
        return date && date.getTime() >= monthAgo && date.getTime() <= now;
      }).length,
    };
  }, [schools]);

  const cityOptions = useMemo(
    () => [...new Set(schools.map((school) => school.city).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [schools],
  );
  const stateOptions = useMemo(
    () => [...new Set(schools.map((school) => school.state).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
    [schools],
  );

  const filteredSchools = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const result = schools.filter((school) => {
      const matchesQuery =
        !normalizedQuery ||
        [school.name, school.code].some((value) =>
          String(value || "").toLocaleLowerCase().includes(normalizedQuery),
        );
      return (
        matchesQuery &&
        (!city || school.city === city) &&
        (!state || school.state === state) &&
        (!status || school.status === status)
      );
    });
    result.sort((first, second) => {
      const comparison =
        sortBy === "created"
          ? (createdDate(first.created_at)?.getTime() || 0) -
            (createdDate(second.created_at)?.getTime() || 0)
          : String(first.name || "").localeCompare(String(second.name || ""));
      return sortDirection === "asc" ? comparison : -comparison;
    });
    return result;
  }, [schools, query, city, state, status, sortBy, sortDirection]);
  const resetKey = [query, city, state, status, sortBy, sortDirection].join("|");
  const pager = usePagination(filteredSchools, PAGE_SIZE, resetKey);

  function toggleSort(field) {
    if (sortBy === field) {
      setSortDirection((direction) => (direction === "asc" ? "desc" : "asc"));
      return;
    }
    setSortBy(field);
    setSortDirection(field === "name" ? "asc" : "desc");
  }

  function closeAddSchool() {
    setAddSchoolOpen(false);
    if (initialAddSchoolOpen) {
      navigate("/master/schools", { replace: true });
    }
  }

  function closeSchoolDetails() {
    navigate("/master/schools", { replace: true });
  }

  const addOpen = addSchoolOpen && !schoolId;

  return (
    <MasterShell>
      <PageHeader
        title="Schools"
        subtitle="Manage school onboarding, configuration and operational status."
        action={
          <button
            className={`btn ${styles.addButton}`}
            type="button"
            onClick={() => setAddSchoolOpen(true)}
            data-drawer-return-focus
          >
            <Plus size={16} aria-hidden="true" />
            Add School
          </button>
        }
      />

      {loading && <Spinner />}
      <ErrorBanner message={error} />

      {!loading && !error && (
        <>
          <div className={styles.summaryGrid} aria-label="School summary">
            <div className={styles.summaryCard}>
              <span className={styles.summaryIcon}><School size={19} aria-hidden="true" /></span>
              <span className={styles.summaryText}>
                <strong className={styles.summaryNumber}>{summary.total}</strong>
                <span className={styles.summaryLabel}>Total Schools</span>
              </span>
            </div>
            <div className={styles.summaryCard}>
              <span className={styles.summaryIcon}><Check size={19} aria-hidden="true" /></span>
              <span className={styles.summaryText}>
                <strong className={styles.summaryNumber}>{summary.active}</strong>
                <span className={styles.summaryLabel}>Active Schools</span>
              </span>
            </div>
            <div className={`${styles.summaryCard} ${styles.summaryCardInactive}`}>
              <span className={styles.summaryIcon}><X size={19} aria-hidden="true" /></span>
              <span className={styles.summaryText}>
                <strong className={styles.summaryNumber}>{summary.inactive}</strong>
                <span className={styles.summaryLabel}>Inactive Schools</span>
              </span>
            </div>
            <div className={styles.summaryCard}>
              <span className={styles.summaryIcon}><CalendarDays size={19} aria-hidden="true" /></span>
              <span className={styles.summaryText}>
                <strong className={styles.summaryNumber}>{summary.recent}</strong>
                <span className={styles.summaryLabel}>Recently Added (Last 30 Days)</span>
              </span>
            </div>
          </div>

          <section className={`card ${styles.tableCard}`} aria-label="Schools list">
            <div className={styles.filters}>
              <label className={styles.search}>
                <Search className={styles.searchIcon} size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search by school name or code"
                  placeholder="Search by school name or code..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <select
                className={styles.filterSelect}
                aria-label="Filter by city"
                value={city}
                onChange={(event) => setCity(event.target.value)}
              >
                <option value="">All Cities</option>
                {cityOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
              <select
                className={styles.filterSelect}
                aria-label="Filter by state"
                value={state}
                onChange={(event) => setState(event.target.value)}
              >
                <option value="">All States</option>
                {stateOptions.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
              <select
                className={styles.filterSelect}
                aria-label="Filter by status"
                value={status}
                onChange={(event) => setStatus(event.target.value)}
              >
                <option value="">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>

            {filteredSchools.length > 0 ? (
              <>
                <div className={styles.tableScroll}>
                  <table className={styles.schoolTable}>
                    <thead>
                      <tr>
                        <th aria-sort={sortBy === "name" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                          <button className={styles.sortButton} type="button" onClick={() => toggleSort("name")}>
                            School <ArrowDownUp size={12} aria-hidden="true" />
                          </button>
                        </th>
                        <th>Code</th>
                        <th>City</th>
                        <th>State</th>
                        <th>Primary Contact</th>
                        <th>Status</th>
                        <th aria-sort={sortBy === "created" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}>
                          <button className={styles.sortButton} type="button" onClick={() => toggleSort("created")}>
                            Created On <ArrowDownUp size={12} aria-hidden="true" />
                          </button>
                        </th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pager.pageItems.map((school) => (
                        <tr key={school.school_id}>
                          <td>
                            <span className={styles.schoolNameCell}>
                              <span className={styles.schoolAvatar} aria-hidden="true">
                                {school.logo_url ? (
                                  <img src={resolveMediaUrl(school.logo_url)} alt="" />
                                ) : schoolInitials(school.name)}
                              </span>
                              <strong>{school.name}</strong>
                            </span>
                          </td>
                          <td>{school.code || "—"}</td>
                          <td>{school.city || "—"}</td>
                          <td>{school.state || "—"}</td>
                          <td>{school.primary_contact || "—"}</td>
                          <td>
                            <Pill tone={school.status === "Active" ? "ok" : "warn"}>
                              {school.status || "Unknown"}
                            </Pill>
                          </td>
                          <td>{formatDate(school.created_at)}</td>
                          <td>
                            <button
                              className={styles.rowAction}
                              type="button"
                              aria-label={`View ${school.name} details`}
                              title={`View ${school.name} details`}
                              onClick={() => navigate(`/master/schools/${school.school_id}`)}
                            >
                              <Eye size={16} aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className={styles.tableFooter}>
                  <Pagination {...pager} />
                </div>
              </>
            ) : (
              <div className={styles.emptyRows}>
                {schools.length ? (
                  <Empty>No schools match the selected search or filters.</Empty>
                ) : (
                  <Empty>No schools yet.</Empty>
                )}
              </div>
            )}
          </section>
        </>
      )}

      {addOpen && (
        <MasterSchoolOnboard
          existingSchools={schools}
          onClose={closeAddSchool}
          onCreated={() => {
            setAddSchoolOpen(false);
            refetch().catch(() => {});
          }}
        />
      )}
      {schoolId && (
        <MasterSchoolDetail
          schoolId={schoolId}
          onClose={closeSchoolDetails}
          onUpdated={() => refetch().catch(() => {})}
        />
      )}
    </MasterShell>
  );
}
