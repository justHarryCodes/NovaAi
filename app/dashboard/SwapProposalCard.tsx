"use client";

import { useEffect, useState } from "react";
import {
  useAccount,
  useChainId,
  useSendTransaction,
  useSwitchChain,
  useWaitForTransactionReceipt,
  useWriteContract,
} from "wagmi";
import { parseUnits } from "viem";
import type { SwapProposal } from "@/lib/ai/tools";
import { showLocalNotification } from "@/lib/showLocalNotification";

const CHAIN_ID_BY_NAME: Record<string, number> = { ethereum: 1, base: 8453 };

const ERC20_APPROVE_ABI = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

type Step = "idle" | "approving" | "swapping" | "done" | "error";

export function SwapProposalCard({ proposal }: { proposal: SwapProposal }) {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync, isPending: switching } = useSwitchChain();
  const {
    writeContractAsync,
    data: approveHash,
    isPending: approveSubmitting,
  } = useWriteContract();
  const {
    sendTransactionAsync,
    data: swapHash,
    isPending: swapSubmitting,
  } = useSendTransaction();

  const [step, setStep] = useState<Step>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { isSuccess: approveConfirmed } = useWaitForTransactionReceipt({ hash: approveHash });
  const { isSuccess: swapConfirmed } = useWaitForTransactionReceipt({ hash: swapHash });

  const targetChainId = CHAIN_ID_BY_NAME[proposal.chain];
  const wrongChain = isConnected && chainId !== targetChainId;

  useEffect(() => {
    if (step === "approving" && approveConfirmed) {
      runSwap();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approveConfirmed]);

  useEffect(() => {
    if (step === "swapping" && swapConfirmed) {
      setStep("done");
      showLocalNotification(
        "Swap confirmed",
        `${proposal.sellToken.amount} ${proposal.sellToken.symbol} → ${proposal.buyToken.amount} ${proposal.buyToken.symbol} confirmed onchain.`
      ).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swapConfirmed]);

  async function runSwap() {
    setStep("swapping");
    try {
      await sendTransactionAsync({
        to: proposal.transaction.to as `0x${string}`,
        data: proposal.transaction.data as `0x${string}`,
        value: BigInt(proposal.transaction.value || "0"),
      });
    } catch (err) {
      setStep("error");
      setErrorMsg(err instanceof Error ? err.message : "Swap transaction failed");
    }
  }

  async function handleConfirm() {
    setErrorMsg(null);
    try {
      if (wrongChain) {
        await switchChainAsync({ chainId: targetChainId });
      }

      if (proposal.allowance) {
        setStep("approving");
        await writeContractAsync({
          address: proposal.allowance.tokenAddress as `0x${string}`,
          abi: ERC20_APPROVE_ABI,
          functionName: "approve",
          args: [
            proposal.allowance.spender as `0x${string}`,
            parseUnits(proposal.sellToken.amount, proposal.sellToken.decimals),
          ],
        });
        // runSwap() fires from the effect once the approval confirms.
      } else {
        await runSwap();
      }
    } catch (err) {
      setStep("error");
      setErrorMsg(err instanceof Error ? err.message : "Transaction failed");
    }
  }

  const busy = switching || approveSubmitting || swapSubmitting || step === "approving" || step === "swapping";

  return (
    <div className="w-full max-w-[75%] rounded-2xl border border-indigo-500/30 bg-indigo-500/5 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-indigo-300">
        Swap proposal — {proposal.chain}
      </p>
      <p className="mt-2 text-sm text-neutral-100">
        {proposal.sellToken.amount} {proposal.sellToken.symbol} → ~{proposal.buyToken.amount}{" "}
        {proposal.buyToken.symbol}
      </p>
      <p className="mt-1 text-xs text-neutral-500">
        Minimum received: {proposal.buyToken.minAmount} {proposal.buyToken.symbol}
      </p>

      {step === "done" ? (
        <p className="mt-3 text-sm font-medium text-emerald-400">Swap confirmed onchain ✓</p>
      ) : (
        <>
          <button
            onClick={handleConfirm}
            disabled={busy || !isConnected}
            className="mt-3 w-full rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40"
          >
            {!isConnected
              ? "Connect wallet"
              : busy
              ? proposal.allowance && step !== "swapping"
                ? "Approving…"
                : "Swapping…"
              : wrongChain
              ? `Switch to ${proposal.chain} & confirm`
              : "Confirm in wallet"}
          </button>
          <p className="mt-2 text-[11px] text-neutral-500">
            This only executes if you approve it in your own wallet — nothing is sent automatically.
          </p>
          {errorMsg && <p className="mt-2 text-xs text-red-400">{errorMsg}</p>}
        </>
      )}
    </div>
  );
}
