import React, { FC, useEffect, useState } from "react";
import UserAnalytics from "../Analytics/UserAnalytics";
import { BiBorderLeft } from "react-icons/bi";
import { PiUsersFourLight } from "react-icons/pi";
import OrdersAnalytics from "../Analytics/OrdersAnalytics";
import AllInvoices from "../Order/AllInvoices";
import {
  useGetOrdersAnalyticsQuery,
  useGetUsersAnalyticsQuery,
} from "@/redux/features/analytics/analyticsApi";
import { FiArrowUpRight, FiArrowDownRight } from "react-icons/fi";

type Props = {
  open?: boolean;
  value?: number;
};

const TrendBadge: FC<{ value: number }> = ({ value }) => {
  const positive = value >= 0;
  return (
    <div className="flex items-center gap-1.5">
      <span
        className={`text-[13px] font-Poppins font-bold ${
          positive ? "text-emerald-600 dark:text-emerald-400" : "text-red-500"
        }`}
      >
        {positive ? "+" : ""}
        {value.toFixed(2)}%
      </span>
      {positive ? (
        <FiArrowUpRight size={15} className="text-emerald-600 dark:text-emerald-400" />
      ) : (
        <FiArrowDownRight size={15} className="text-red-500" />
      )}
    </div>
  );
};

const DashboardWidgets: FC<Props> = ({ open }) => {
  const [ordersComparePercentage, setOrdersComparePercentage] = useState<any>();
  const [userComparePercentage, setuserComparePercentage] = useState<any>();

  const { data, isLoading } = useGetUsersAnalyticsQuery({});
  const { data: ordersData, isLoading: ordersLoading } =
    useGetOrdersAnalyticsQuery({});

  useEffect(() => {
    if (isLoading && ordersLoading) {
      return;
    } else {
      if (data && ordersData) {
        const usersLastTwoMonths = data.users.last12Months.slice(-2);
        const ordersLastTwoMonths = ordersData.orders.last12Months.slice(-2);

        if (
          usersLastTwoMonths.length === 2 &&
          ordersLastTwoMonths.length === 2
        ) {
          const usersCurrentMonth = usersLastTwoMonths[1].count;
          const usersPreviousMonth = usersLastTwoMonths[0].count;
          const ordersCurrentMonth = ordersLastTwoMonths[1].count;
          const ordersPreviousMonth = ordersLastTwoMonths[0].count;

          const usersPercentChange =
            usersPreviousMonth !== 0
              ? ((usersCurrentMonth - usersPreviousMonth) /
                  usersPreviousMonth) *
                100
              : 100;

          const ordersPercentChange =
            ordersPreviousMonth !== 0
              ? ((ordersCurrentMonth - ordersPreviousMonth) /
                  ordersPreviousMonth) *
                100
              : 100;

          setuserComparePercentage({
            currentMonth: usersCurrentMonth,
            previousMonth: usersPreviousMonth,
            percentChange: usersPercentChange,
          });

          setOrdersComparePercentage({
            currentMonth: ordersCurrentMonth,
            previousMonth: ordersPreviousMonth,
            percentChange: ordersPercentChange,
          });
        }
      }
    }
  }, [isLoading, ordersLoading, data, ordersData]);

  return (
    <div className="p-6">
      {/* top widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">
        <div className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-6 flex items-center justify-between">
          <div>
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center mb-3">
              <BiBorderLeft className="text-emerald-600 text-[22px]" />
            </div>
            <h5 className="font-Poppins font-bold text-surface-900 dark:text-white text-[24px]">
              {ordersComparePercentage?.currentMonth ?? 0}
            </h5>
            <p className="font-Poppins text-sm text-surface-500 dark:text-surface-400 mt-0.5">
              Sales Obtained
            </p>
          </div>
          {ordersComparePercentage && (
            <TrendBadge value={ordersComparePercentage.percentChange} />
          )}
        </div>

        <div className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-6 flex items-center justify-between">
          <div>
            <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/40 flex items-center justify-center mb-3">
              <PiUsersFourLight className="text-brand-600 text-[22px]" />
            </div>
            <h5 className="font-Poppins font-bold text-surface-900 dark:text-white text-[24px]">
              {userComparePercentage?.currentMonth ?? 0}
            </h5>
            <p className="font-Poppins text-sm text-surface-500 dark:text-surface-400 mt-0.5">
              New Users
            </p>
          </div>
          {userComparePercentage && (
            <TrendBadge value={userComparePercentage.percentChange} />
          )}
        </div>
      </div>

      {/* charts */}
      <div className="grid grid-cols-1 lg:grid-cols-[65%,35%] gap-6">
        <div className="rounded-3xl border border-surface-100 dark:border-surface-800 p-5">
          <UserAnalytics isDashboard={true} />
        </div>
        <div className="rounded-3xl border border-surface-100 dark:border-surface-800 p-5">
          <p className="hidden">Notifications</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[65%,35%] gap-6 mt-6">
        <div className="rounded-3xl border border-surface-100 dark:border-surface-800 p-5">
          <OrdersAnalytics isDashboard={true} />
        </div>
        <div className="rounded-3xl border border-surface-100 dark:border-surface-800 p-5">
          <h5 className="font-Poppins font-semibold text-surface-900 dark:text-white text-[16px] pb-3">
            Recent Transactions
          </h5>
          <AllInvoices isDashboard={true} />
        </div>
      </div>
    </div>
  );
};

export default DashboardWidgets;