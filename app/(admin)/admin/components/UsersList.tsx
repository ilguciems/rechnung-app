"use client";
import {
  ArrowUpDown,
  Ban,
  ChevronDown,
  ChevronUp,
  Filter,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { ConfirmationModal } from "@/app/components";
import {
  cardBaseClass,
  cardClass,
  fieldLabelClass,
} from "@/app/components/surface";
import { useGlobalUsersList } from "@/hooks";
import { useUrlState } from "@/hooks/useUrlState";
import { useSession } from "@/lib/auth-client";
import { formatDate } from "@/lib/format-date";
import Pagination from "./Pagination";
import SkeletonLoader from "./SkeletonLoader";

const PAGE_SIZE = 5;

export default function UsersList() {
  const t = useTranslations("admin.usersList");
  const [page, setPage] = useUrlState<number>("page", 1);
  const [sortDirection, setSortDirection] = useUrlState<"asc" | "desc">(
    "sortDirection",
    "desc",
  );
  const [searchField, setSearchField] = useUrlState<"name" | "email">(
    "searchField",
    "name",
  );
  const [searchValue, setSearchValue] = useUrlState<string>("searchValue", "");
  const [filterValue, setFilterValue] = useUrlState<string>("filterValue", "");
  const [pageSize, setPageSize] = useUrlState<number>("pageSize", PAGE_SIZE);

  const handleSortDirection = () => {
    setSortDirection(sortDirection === "asc" ? "desc" : "asc", { page: 1 });
  };

  const handleFilterValue = (value: string) => {
    setFilterValue(value, { page: 1 });
  };

  const handlePageSize = (value: number) => {
    setPageSize(value, { page: 1 });
  };

  const [tempSearchValue, setTempSearchValue] = useState(searchValue);

  const executeSearch = () => {
    setSearchValue(tempSearchValue, { page: 1 });
  };

  useEffect(() => {
    if (tempSearchValue === "" && searchValue !== "") {
      const timeout = setTimeout(() => {
        setSearchValue("", { page: 1 });
      }, 300);
      return () => clearTimeout(timeout);
    }
  }, [tempSearchValue, searchValue, setSearchValue]);

  useEffect(() => {
    setTempSearchValue(searchValue);
  }, [searchValue]);

  const {
    data,
    isLoading,
    isError,
    isFetching,
    isPlaceholderData,
    setRole,
    setBan,
  } = useGlobalUsersList({
    sortDirection: sortDirection,
    limit: pageSize,
    offset: (page - 1) * pageSize,
    searchValue: searchValue,
    searchField: searchField,
    searchOperator: "contains",
    filterField: "role",
    filterValue: filterValue,
  });
  const { data: session } = useSession();

  const users = data?.users;
  const totalUsers = data?.total;

  const totalPages = useMemo(() => {
    return Math.ceil((totalUsers || 0) / pageSize);
  }, [totalUsers, pageSize]);

  const skeletonSlots = useMemo(
    () => Array.from({ length: pageSize }, (_, index) => `skeleton-${index}`),
    [pageSize],
  );

  const [modalConfig, setModalConfig] = useState<{
    type: "role" | "ban";
    userId: string;
    userName: string;
    currentVal: string | undefined | null | boolean;
  } | null>(null);

  const [banReason, setBanReason] = useState("");
  const [banDuration, setBanDuration] = useState("0");

  const closeAndReset = () => {
    setModalConfig(null);
    setBanReason("");
    setBanDuration("0");
  };

  const handleConfirm = () => {
    if (!modalConfig) return;

    if (modalConfig.type === "role") {
      const newRole = modalConfig.currentVal === "admin" ? "user" : "admin";
      setRole.mutate(
        { userId: modalConfig.userId, role: newRole },
        { onSuccess: closeAndReset },
      );
    } else {
      const isBanning = !modalConfig.currentVal;
      const expires =
        banDuration !== "0"
          ? parseInt(banDuration, 10) * 24 * 60 * 60
          : undefined;

      setBan.mutate(
        {
          userId: modalConfig.userId,
          ban: isBanning,
          reason: isBanning ? banReason : undefined,
          expires: isBanning ? expires : undefined,
        },
        { onSuccess: closeAndReset },
      );
    }
  };

  return (
    <>
      <div className={`${cardClass} mb-6`}>
        <div className="flex flex-col lg:flex-row lg:items-center gap-4">
          <div className="flex-1 flex flex-col sm:flex-row items-stretch gap-4">
            <div className="relative min-w-22">
              <label
                htmlFor="page-size"
                className={`absolute -top-2 left-2 z-10 px-1.5 text-[10px] font-bold uppercase leading-4 tracking-wider text-gray-500 dark:text-gray-400 ${fieldLabelClass}`}
              >
                {t("perPage")}
              </label>
              <div className="relative h-10">
                <select
                  id="page-size"
                  value={pageSize}
                  onChange={(e) => handlePageSize(parseInt(e.target.value, 10))}
                  className="w-full h-full pl-3 pr-8 bg-white border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 outline-none hover:border-gray-400 focus:ring-2 focus:ring-black appearance-none transition-[color,background-color,border-color,box-shadow] cursor-pointer dark:bg-gray-950 dark:border-gray-700 dark:text-gray-200 dark:hover:border-gray-500 dark:focus:ring-white"
                >
                  {[5, 10, 15, 20, 50].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
              </div>
            </div>
            <div className="flex-1 flex items-stretch h-10">
              <div className="relative shrink-0 group">
                <select
                  aria-label={t("searchFieldLabel")}
                  value={searchField}
                  onChange={(e) =>
                    setSearchField(e.target.value as "name" | "email")
                  }
                  className="h-full pl-4 pr-9 py-2 bg-white border border-gray-300 rounded-l-lg text-sm font-medium text-gray-600 outline-none hover:bg-gray-100 cursor-pointer appearance-none transition-[color,background-color,border-color,box-shadow] border-r-0
               focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black focus-visible:bg-white z-20 relative dark:bg-gray-950 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-900 dark:focus-visible:bg-gray-950 dark:focus-visible:ring-white"
                >
                  <option value="name">{t("name")}</option>
                  <option value="email">{t("email")}</option>
                </select>
                <ChevronDown
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none transition-colors
               group-focus-within:text-black z-30 dark:text-gray-500 dark:group-focus-within:text-white"
                />
              </div>
              <div className="w-px bg-gray-300 my-2 z-10 dark:bg-gray-700" />
              <div className="relative flex-1 group">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors dark:text-gray-500 dark:group-focus-within:text-white" />
                <input
                  type="text"
                  placeholder={t("searchPlaceholder", {
                    field: searchField === "name" ? t("name") : t("email"),
                  })}
                  value={tempSearchValue}
                  onChange={(e) => setTempSearchValue(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && executeSearch()}
                  className="w-full h-full pl-10 pr-4 py-2 bg-white border-y border-gray-300 outline-none text-sm text-gray-700 transition-[color,background-color,border-color,box-shadow] focus:bg-white placeholder:text-gray-500 dark:bg-gray-950 dark:border-gray-700 dark:text-gray-100 dark:placeholder:text-gray-500 dark:focus:bg-gray-950"
                />
              </div>
              <button
                type="button"
                aria-label={t("searchButton")}
                onClick={executeSearch}
                className="px-3 bg-gray-950 hover:bg-gray-800 active:bg-gray-900 text-white font-semibold text-sm rounded-r-lg transition-[color,background-color,border-color,box-shadow] flex items-center shadow-[inset_-1px_0_0_rgba(0,0,0,0.1)] dark:bg-white dark:text-black dark:hover:bg-gray-200 dark:active:bg-gray-300"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative min-w-32.5">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
              <select
                aria-label={t("filterByRole")}
                onChange={(e) => handleFilterValue(e.target.value)}
                value={filterValue}
                className="h-10 w-full pl-10 pr-8 py-2 bg-white border border-gray-300 rounded-lg appearance-none focus:ring-2 focus:ring-black outline-none cursor-pointer text-sm font-medium text-gray-700 dark:bg-gray-950 dark:border-gray-700 dark:text-gray-200 dark:focus:ring-white"
              >
                <option value="">{t("allRoles")}</option>
                <option value="admin">{t("adminRole")}</option>
                <option value="user">{t("userRole")}</option>
              </select>
              <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
            </div>
            <button
              type="button"
              aria-label={t("sortDirection")}
              onClick={handleSortDirection}
              className="h-10 flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-white active:bg-gray-100 transition-colors shadow-sm group text-sm font-medium text-gray-600 dark:bg-gray-950 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-900 dark:active:bg-gray-800"
            >
              <ArrowUpDown className="w-4 h-4 text-gray-500 group-hover:text-black transition-colors dark:text-gray-500 dark:group-hover:text-white" />
              {sortDirection === "asc" ? (
                <ChevronDown className="w-4 h-4 text-gray-500 hover:text-black dark:text-gray-400 dark:hover:text-white" />
              ) : (
                <ChevronUp className="w-4 h-4 text-gray-500 hover:text-black dark:text-gray-400 dark:hover:text-white" />
              )}
            </button>
          </div>
        </div>
      </div>
      {((users && users?.length > 0) || isLoading) && (
        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={setPage}
          disabled={isPlaceholderData}
        />
      )}
      <div className="min-h-[40.1rem] sm:min-h-[22.6rem]">
        {isLoading ? (
          <ul
            aria-busy="true"
            aria-label={t("loading")}
            className={`${cardBaseClass} overflow-x-auto divide-y divide-gray-200 dark:divide-gray-700`}
          >
            {skeletonSlots.map((slot) => (
              <SkeletonLoader key={slot} />
            ))}
          </ul>
        ) : isError ? (
          <div className="flex items-center justify-center h-40">
            <span role="alert" className="text-red-600 text-sm">
              {t("loadError")}
            </span>
          </div>
        ) : (
          <div
            aria-busy={isFetching}
            className={`transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}
          >
            {users?.length === 0 ? (
              <div className="flex items-center justify-center h-40">
                <span className="text-gray-500 text-sm">{t("noUsers")}</span>
              </div>
            ) : (
              <ul
                className={`${cardBaseClass} overflow-x-auto divide-y divide-gray-200 dark:divide-gray-700`}
              >
                {users?.map((user) => {
                  const isActionsAllowed =
                    user.role !== "superadmin" && user.id !== session?.user?.id;
                  return (
                    <li
                      key={user.id}
                      className="grid grid-cols-6 gap-4 p-4 items-center hover:bg-gray-50/50 transition-colors dark:hover:bg-gray-800"
                    >
                      <div className="col-span-4 sm:col-span-2">
                        <div className="font-medium text-gray-900 dark:text-white">
                          {user.name}
                        </div>
                        <div className="text-gray-500 text-xs dark:text-gray-400">
                          {user.email}
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-1">
                        <div className="flex flex-col gap-1 items-end sm:items-start">
                          <span
                            className={`w-fit px-2 py-0.5 rounded text-[12px] font-bold uppercase ${
                              user.role === "admin" ||
                              user.role === "superadmin"
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                                : "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200"
                            }`}
                          >
                            {user.id === session?.user?.id
                              ? t("myAccount")
                              : user.role}
                          </span>
                        </div>
                      </div>
                      <div className="col-span-4 sm:col-span-2 gap-1">
                        <div className="flex flex-col gap-1">
                          {user.banned ? (
                            <div className="flex flex-col">
                              <span className="bg-red-100 text-red-700 w-fit px-2 py-0.5 rounded text-[10px] font-bold uppercase">
                                {user.banExpires
                                  ? t("bannedUntil", {
                                      date: formatDate(user.banExpires),
                                    })
                                  : t("bannedPermanent")}
                              </span>
                              <span className="text-gray-500 text-xs">
                                {t("banReason", {
                                  reason:
                                    user.banReason &&
                                    user.banReason !== "No reason"
                                      ? user.banReason
                                      : t("noReason"),
                                })}
                              </span>
                            </div>
                          ) : (
                            <span className="w-fit px-2 py-0.5 rounded text-[12px] font-bold uppercase bg-emerald-100 text-emerald-700">
                              {t("active")}
                            </span>
                          )}
                        </div>
                      </div>
                      {isActionsAllowed && (
                        <div className="text-sm font-medium col-span-2 sm:col-span-1">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setModalConfig({
                                  type: "role",
                                  userId: user.id,
                                  userName: user.name,
                                  currentVal: user.role,
                                })
                              }
                              disabled={
                                setRole.isPending ||
                                user.id === session?.user.id
                              }
                              className="p-2 hover:bg-gray-100 rounded-lg cursor:pointer dark:hover:bg-gray-800"
                              title={t("changeRole")}
                            >
                              {user.role === "admin" ? (
                                <ShieldAlert className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                              ) : (
                                <ShieldCheck className="w-6 h-6 text-gray-700 dark:text-gray-500" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setModalConfig({
                                  type: "ban",
                                  userId: user.id,
                                  userName: user.name,
                                  currentVal: user.banned,
                                })
                              }
                              disabled={
                                setBan.isPending || user.id === session?.user.id
                              }
                              className="p-2 hover:bg-red-50 rounded-lg cursor:pointer dark:hover:bg-gray-800"
                              title={user.banned ? t("unban") : t("ban")}
                            >
                              {user.banned ? (
                                <UserCheck className="w-6 h-6 text-green-600 dark:text-green-400" />
                              ) : (
                                <Ban className="w-6 h-6 text-red-600 dark:text-red-400" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>
      {((users && users?.length > 0) || isLoading) && (
        <Pagination
          page={page}
          totalPages={totalPages}
          onChange={setPage}
          disabled={isPlaceholderData}
        />
      )}
      <ConfirmationModal
        isOpen={!!modalConfig}
        onClose={closeAndReset}
        onConfirm={handleConfirm}
        isPending={setRole.isPending || setBan.isPending}
        tone={
          modalConfig?.type === "ban" && !modalConfig.currentVal
            ? "danger"
            : "default"
        }
        title={
          modalConfig?.type === "role"
            ? t("changeRole")
            : modalConfig?.currentVal
              ? t("unban")
              : t("banUser")
        }
        description={
          modalConfig?.type === "role"
            ? t("changeRoleConfirm", { name: modalConfig?.userName ?? "" })
            : t("banUserConfirm", { name: modalConfig?.userName ?? "" })
        }
      >
        {modalConfig?.type === "ban" && !modalConfig.currentVal && (
          <div className="space-y-3 pt-2">
            <div className="grid relative mb-4">
              <label
                htmlFor="ban-reason"
                className="text-xs text-gray-700 px-2 absolute -top-2 left-2 z-10 bg-white dark:bg-gray-800 dark:text-gray-400"
              >
                {t("banReasonLabel")}
              </label>
              <div className="relative">
                <input
                  id="ban-reason"
                  className="border p-2 rounded w-full border-gray-500 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-400"
                  placeholder={t("banReasonPlaceholder")}
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                />
              </div>
            </div>
            <div className="grid relative mb-4">
              <label
                htmlFor="ban-duration"
                className="text-xs text-gray-700 px-2 absolute -top-2 left-2 bg-white dark:bg-gray-800 dark:text-gray-400 z-10"
              >
                {t("duration")}
              </label>
              <select
                id="ban-duration"
                className="border p-2 rounded w-full border-gray-500 min-h-10 dark:bg-gray-800 dark:border-gray-600 dark:text-gray-400"
                value={banDuration}
                onChange={(e) => setBanDuration(e.target.value)}
              >
                <option value="0">{t("permanent")}</option>
                <option value="1">{t("oneDay")}</option>
                <option value="7">{t("sevenDays")}</option>
                <option value="30">{t("thirtyDays")}</option>
              </select>
            </div>
          </div>
        )}
      </ConfirmationModal>
    </>
  );
}
