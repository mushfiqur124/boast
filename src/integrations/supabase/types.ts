export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      ai_takes: {
        Row: { competition_id: string; content: Json; created_at: string; data_hash: string; id: string; model: string | null }
        Insert: { competition_id: string; content: Json; created_at?: string; data_hash: string; id?: string; model?: string | null }
        Update: { competition_id?: string; content?: Json; created_at?: string; data_hash?: string; id?: string; model?: string | null }
        Relationships: []
      }
      activities: {
        Row: {
          competition_id: string
          completed: boolean
          created_at: string
          format: string
          id: string
          name: string
          type: string
          unit: string | null
          winner: string | null
        }
        Insert: {
          competition_id: string
          completed?: boolean
          created_at?: string
          format?: string
          id?: string
          name: string
          type: string
          unit?: string | null
          winner?: string | null
        }
        Update: {
          competition_id?: string
          completed?: boolean
          created_at?: string
          format?: string
          id?: string
          name?: string
          type?: string
          unit?: string | null
          winner?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activities_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      competitions: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          status: string
        }
        Insert: {
          code: string
          created_at?: string
          id?: string
          name: string
          status?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          status?: string
        }
        Relationships: []
      }
      matches: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          player1_id: string
          player2_id: string
          winner_id: string
        }
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          player1_id: string
          player2_id: string
          winner_id: string
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          player1_id?: string
          player2_id?: string
          winner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "matches_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          created_at: string
          id: string
          name: string
          team_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          team_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "participants_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      roasts: {
        Row: {
          competition_id: string
          content: Json
          created_at: string
          id: string
          model: string | null
          spice: string
        }
        Insert: {
          competition_id: string
          content: Json
          created_at?: string
          id?: string
          model?: string | null
          spice?: string
        }
        Update: {
          competition_id?: string
          content?: Json
          created_at?: string
          id?: string
          model?: string | null
          spice?: string
        }
        Relationships: [
          {
            foreignKeyName: "roasts_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      scores: {
        Row: {
          activity_id: string
          created_at: string
          id: string
          individual_score: number | null
          participant_id: string | null
          points_earned: number
          score_type: string
          team_id: string | null
          value: number | null
        }
        Insert: {
          activity_id: string
          created_at?: string
          id?: string
          individual_score?: number | null
          participant_id?: string | null
          points_earned?: number
          score_type?: string
          team_id?: string | null
          value?: number | null
        }
        Update: {
          activity_id?: string
          created_at?: string
          id?: string
          individual_score?: number | null
          participant_id?: string | null
          points_earned?: number
          score_type?: string
          team_id?: string | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "scores_activity_id_fkey"
            columns: ["activity_id"]
            isOneToOne: false
            referencedRelation: "activities"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scores_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      scoring_rules: {
        Row: {
          competition_id: string
          created_at: string | null
          first_place_bonus: number
          id: string
          last_place_penalty: number
          second_place_bonus: number
          team_loss_points: number
          team_win_points: number
          updated_at: string | null
        }
        Insert: {
          competition_id: string
          created_at?: string | null
          first_place_bonus?: number
          id?: string
          last_place_penalty?: number
          second_place_bonus?: number
          team_loss_points?: number
          team_win_points?: number
          updated_at?: string | null
        }
        Update: {
          competition_id?: string
          created_at?: string | null
          first_place_bonus?: number
          id?: string
          last_place_penalty?: number
          second_place_bonus?: number
          team_loss_points?: number
          team_win_points?: number
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "scoring_rules_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: true
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
      teams: {
        Row: {
          captain: string
          competition_id: string
          created_at: string
          id: string
          name: string
          total_score: number
        }
        Insert: {
          captain: string
          competition_id: string
          created_at?: string
          id?: string
          name: string
          total_score?: number
        }
        Update: {
          captain?: string
          competition_id?: string
          created_at?: string
          id?: string
          name?: string
          total_score?: number
        }
        Relationships: [
          {
            foreignKeyName: "teams_competition_id_fkey"
            columns: ["competition_id"]
            isOneToOne: false
            referencedRelation: "competitions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DefaultSchema = Database[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? (Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      Database[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof Database },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof Database },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof Database }
  ? Database[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof Database },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof Database
  }
    ? keyof Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof Database }
  ? Database[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
